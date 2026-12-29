import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { ColumnCategory, Priority, SafeUser, TaskStatus } from "./types";
import { closeTaskGap, insertTaskAt } from "./order";

type Tx = Prisma.TransactionClient;
export type TaskInput = {
  title: string;
  description: string | null;
  priority: Priority;
  assigneeId: string | null;
  status?: TaskStatus;
};
type Note = { changeType: string; detail?: string };
type Destination = { boardId: string } | { columnId: string; position: number } | null;

export const assigneeFields = { id: true, firstName: true, lastName: true, username: true } as const;
export const taskInclude = {
  assignee: { select: assigneeFields },
  column: { select: { id: true, title: true, board: { select: { id: true, title: true } } } },
} as const;

export function columnStatus(category: ColumnCategory): TaskStatus {
  return category === "DONE" ? "DONE" : "OPEN";
}

export function completion(status: TaskStatus, previous: Date | null = null) {
  return status === "DONE" ? previous ?? new Date() : null;
}

export async function record(tx: Tx, user: SafeUser, taskId: string, notes: Note[]) {
  if (!notes.length) return;
  await tx.taskHistory.createMany({
    data: notes.map((entry) => ({ taskId, username: user.username, ...entry })),
  });
}

async function currentTask(tx: Tx, id: string, version: number) {
  const task = await tx.task.findUniqueOrThrow({ where: { id }, include: taskInclude });
  if (task.version !== version) throw new Error("Task has changed. Reload and try again.");
  return task;
}

export async function addTask(tx: Tx, user: SafeUser, columnId: string | null, data: TaskInput) {
  const column = columnId ? await tx.column.findUniqueOrThrow({ where: { id: columnId } }) : null;
  const status = column ? columnStatus(column.category) : data.status ?? "OPEN";
  const position = columnId ? await tx.task.count({ where: { columnId } }) : 0;
  const task = await tx.task.create({
    data: {
      ...data, columnId, status, position, description: data.description || null,
      completedAt: completion(status), createdById: user.id, updatedById: user.id,
    },
    include: taskInclude,
  });
  const notes: Note[] = [{ changeType: "Task created" }];
  if (task.assignee) notes.push({ changeType: "Assignee set", detail: task.assignee.username });
  await record(tx, user, task.id, notes);
  return task;
}

export async function editTask(tx: Tx, user: SafeUser, id: string, version: number, patch: Partial<TaskInput>) {
  const previous = await currentTask(tx, id, version);
  if (previous.columnId && patch.status !== undefined && patch.status !== previous.status) {
    throw new Error("Move the task to change its board status.");
  }
  const task = await tx.task.update({
    where: { id, version },
    data: {
      ...patch, version: { increment: 1 }, updatedById: user.id,
      completedAt: completion(patch.status ?? previous.status, previous.completedAt),
    },
    include: taskInclude,
  });
  const notes: Note[] = [];
  if (task.title !== previous.title) notes.push({ changeType: "Title changed" });
  if (task.description !== previous.description) notes.push({ changeType: "Description changed" });
  if (task.priority !== previous.priority) {
    notes.push({ changeType: "Priority changed", detail: previous.priority + " → " + task.priority });
  }
  if (task.status !== previous.status) {
    notes.push({ changeType: "Status changed", detail: previous.status + " → " + task.status });
  }
  if (task.assigneeId !== previous.assigneeId) {
    notes.push({ changeType: task.assignee ? "Assignee changed" : "Assignee removed",
      detail: (previous.assignee?.username ?? "Unassigned") + " → " + (task.assignee?.username ?? "Unassigned") });
  }
  await record(tx, user, id, notes);
  return task;
}

export async function removeTask(tx: Tx, id: string, version: number) {
  const { columnId, position } = await currentTask(tx, id, version);
  await tx.task.delete({ where: { id, version } });
  if (columnId) await closeTaskGap(tx, columnId, position);
}

export async function placeTask(tx: Tx, user: SafeUser, id: string, version: number, destination: Destination) {
  const previous = await currentTask(tx, id, version);
  const target = destination === null ? null : "columnId" in destination
    ? await tx.column.findUniqueOrThrow({ where: { id: destination.columnId } })
    : await tx.column.findFirstOrThrow({ where: { boardId: destination.boardId }, orderBy: { position: "asc" } });
  const isDrag = destination && "position" in destination;
  if (isDrag && (!previous.column || previous.column.board.id !== target?.boardId)) {
    throw new Error("Choose a board to transfer a task.");
  }
  if ((!target && !previous.column) ||
    (destination && "boardId" in destination && destination.boardId === previous.column?.board.id) ||
    (isDrag && target?.id === previous.columnId && destination.position === previous.position)) {
    return previous;
  }

  if (previous.columnId) {
    await tx.task.update({ where: { id, version }, data: { columnId: null, position: 0 } });
    await closeTaskGap(tx, previous.columnId, previous.position);
  }
  let position = 0;
  if (target) {
    if (isDrag) {
      position = destination.position;
      await insertTaskAt(tx, target.id, position);
    } else {
      position = await tx.task.count({ where: { columnId: target.id } });
    }
  }
  const status = target ? columnStatus(target.category) : previous.status;
  const task = await tx.task.update({
    where: { id, version },
    data: {
      columnId: target?.id ?? null, position, status, completedAt: completion(status, previous.completedAt),
      version: { increment: 1 }, updatedById: user.id,
    },
    include: taskInclude,
  });
  const notes: Note[] = [{
    changeType: !target ? "Removed from board" : isDrag ? "Task moved" : "Assigned to board",
    detail: !target ? previous.column?.board.title : isDrag ? target.title : task.column?.board.title,
  }];
  if (status !== previous.status) notes.push({ changeType: "Status changed", detail: previous.status + " → " + status });
  await record(tx, user, id, notes);
  return task;
}
