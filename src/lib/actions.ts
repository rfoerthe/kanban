"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAuth, requireRole } from "@/lib/auth";
import type { ColumnCategory, Priority, TaskStatus } from "@/lib/types";
import {
  idSchema, titleSchema, positionSchema, versionSchema, categorySchema,
  taskSchema, backlogSchema, editTaskSchema, editBacklogSchema,
} from "@/lib/validation";
import { closeColumnGap, reorderColumn } from "./order";
import {
  addTask, editTask, removeTask, placeTask, columnStatus, completion,
  assigneeFields, taskInclude, type TaskInput,
} from "./task-writes";

const columns = {
  orderBy: { position: "asc" },
  include: { tasks: { orderBy: { position: "asc" }, include: { assignee: { select: assigneeFields } } } },
} as const;

export async function getAssignableUsers() {
  await requireAuth();
  return prisma.user.findMany({ select: assigneeFields, orderBy: { firstName: "asc" } });
}

export async function getBoards() {
  await requireAuth();
  return prisma.board.findMany({ orderBy: { createdAt: "desc" }, include: { columns } });
}

export async function getBoard(boardId: string) {
  await requireAuth();
  return prisma.board.findUnique({ where: { id: idSchema.parse(boardId) }, include: { columns } });
}

export async function getBoardSummaries() {
  await requireAuth();
  return prisma.board.findMany({ select: { id: true, title: true }, orderBy: { title: "asc" } });
}

export async function createBoard(title: string) {
  await requireRole(["ADMIN"]);
  const board = await prisma.board.create({
    data: {
      title: titleSchema.parse(title),
      columns: { create: [
        { title: "To Do", category: "TODO", position: 0 },
        { title: "In Progress", category: "IN_PROGRESS", position: 1 },
        { title: "Done", category: "DONE", position: 2 },
      ] },
    },
    include: { columns },
  });
  revalidatePath("/");
  return board;
}

export async function updateBoard(boardId: string, title: string) {
  await requireRole(["ADMIN"]);
  const board = await prisma.board.update({
    where: { id: idSchema.parse(boardId) }, data: { title: titleSchema.parse(title) },
  });
  revalidatePath("/");
  return board;
}

export async function deleteBoard(boardId: string) {
  const user = await requireRole(["ADMIN"]);
  idSchema.parse(boardId);
  await prisma.$transaction(async (tx) => {
    const board = await tx.board.findUniqueOrThrow({ where: { id: boardId } });
    const where = { column: { boardId } };
    const tasks = await tx.task.findMany({ where, select: { id: true } });
    if (tasks.length) {
      await tx.task.updateMany({
        where, data: { columnId: null, position: 0, version: { increment: 1 }, updatedById: user.id },
      });
      await tx.taskHistory.createMany({ data: tasks.map(({ id }) => ({
        taskId: id, username: user.username, changeType: "Removed from board", detail: board.title,
      })) });
    }
    await tx.board.delete({ where: { id: boardId } });
  });
  revalidatePath("/");
}

export async function createColumn(boardId: string, title: string, category: ColumnCategory = "TODO") {
  await requireRole(["ADMIN"]);
  idSchema.parse(boardId);
  const column = await prisma.$transaction(async (tx) => {
    const position = await tx.column.count({ where: { boardId } });
    return tx.column.create({
      data: { boardId, position, title: titleSchema.parse(title), category: categorySchema.parse(category) },
      include: columns.include,
    });
  });
  revalidatePath("/");
  return column;
}

export async function updateColumn(columnId: string, title: string, category: ColumnCategory) {
  const user = await requireRole(["ADMIN"]);
  idSchema.parse(columnId);
  categorySchema.parse(category);
  const column = await prisma.$transaction(async (tx) => {
    await tx.column.update({ where: { id: columnId }, data: { title: titleSchema.parse(title), category } });
    const status = columnStatus(category);
    const where = { columnId, status: { not: status } };
    const changed = await tx.task.findMany({ where, select: { id: true, status: true } });
    if (changed.length) {
      await tx.task.updateMany({
        where, data: { status, completedAt: completion(status), version: { increment: 1 }, updatedById: user.id },
      });
      await tx.taskHistory.createMany({ data: changed.map((task) => ({
        taskId: task.id, username: user.username, changeType: "Status changed", detail: task.status + " → " + status,
      })) });
    }
    return tx.column.findUniqueOrThrow({ where: { id: columnId }, include: columns.include });
  });
  revalidatePath("/");
  return column;
}

export async function deleteColumn(columnId: string) {
  await requireRole(["ADMIN"]);
  idSchema.parse(columnId);
  await prisma.$transaction(async (tx) => {
    if (await tx.task.count({ where: { columnId } })) throw new Error("Move all tasks first.");
    const { boardId, position } = await tx.column.delete({ where: { id: columnId } });
    await closeColumnGap(tx, boardId, position);
  });
  revalidatePath("/");
}

export async function reorderColumns(columnId: string, newPosition: number) {
  await requireRole(["ADMIN"]);
  await prisma.$transaction((tx) => reorderColumn(tx, idSchema.parse(columnId), positionSchema.parse(newPosition)));
  revalidatePath("/");
}

export async function getTaskHistory(taskId: string) {
  await requireAuth();
  return prisma.taskHistory.findMany({
    where: { taskId: idSchema.parse(taskId) }, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
}

export async function getBacklogTasks() {
  await requireAuth();
  return prisma.task.findMany({ orderBy: [{ createdAt: "desc" }, { id: "desc" }], include: taskInclude });
}

export async function createTask(
  columnId: string, title: string, description = "", priority: Priority = "MEDIUM", assigneeId: string | null = null,
) {
  const user = await requireRole(["ADMIN", "USER"]);
  const data = taskSchema.parse({ title, description, priority, assigneeId });
  const task = await prisma.$transaction((tx) => addTask(tx, user, idSchema.parse(columnId), data));
  revalidatePath("/");
  return task;
}

export async function createBacklogTask(
  title: string, description = "", priority: Priority = "MEDIUM", status: TaskStatus = "OPEN", assigneeId: string | null = null,
) {
  const user = await requireRole(["ADMIN", "USER"]);
  const data = backlogSchema.parse({ title, description, priority, status, assigneeId });
  const task = await prisma.$transaction((tx) => addTask(tx, user, null, data));
  revalidatePath("/");
  return task;
}

export async function updateTask(id: string, patch: Partial<Omit<TaskInput, "status">>, version: number) {
  const user = await requireRole(["ADMIN", "USER"]);
  const data = editTaskSchema.parse(patch);
  const task = await prisma.$transaction((tx) => editTask(tx, user, idSchema.parse(id), versionSchema.parse(version), data));
  revalidatePath("/");
  return task;
}

export async function updateBacklogTask(id: string, patch: Partial<TaskInput>, version: number) {
  const user = await requireRole(["ADMIN", "USER"]);
  const data = editBacklogSchema.parse(patch);
  const task = await prisma.$transaction((tx) => editTask(tx, user, idSchema.parse(id), versionSchema.parse(version), data));
  revalidatePath("/");
  return task;
}

export async function deleteTask(id: string, version: number) {
  await requireRole(["ADMIN", "USER"]);
  await prisma.$transaction((tx) => removeTask(tx, idSchema.parse(id), versionSchema.parse(version)));
  revalidatePath("/");
}

export async function moveTask(id: string, columnId: string, position: number, version: number) {
  const user = await requireRole(["ADMIN", "USER"]);
  const target = { columnId: idSchema.parse(columnId), position: positionSchema.parse(position) };
  const task = await prisma.$transaction((tx) => placeTask(tx, user, idSchema.parse(id), versionSchema.parse(version), target));
  revalidatePath("/");
  return task;
}

export async function assignTaskToBoard(id: string, boardId: string, version: number) {
  const user = await requireRole(["ADMIN", "USER"]);
  const target = { boardId: idSchema.parse(boardId) };
  const task = await prisma.$transaction((tx) => placeTask(tx, user, idSchema.parse(id), versionSchema.parse(version), target));
  revalidatePath("/");
  return task;
}

export async function unassignTaskFromBoard(id: string, version: number) {
  const user = await requireRole(["ADMIN", "USER"]);
  const task = await prisma.$transaction((tx) => placeTask(tx, user, idSchema.parse(id), versionSchema.parse(version), null));
  revalidatePath("/");
  return task;
}
