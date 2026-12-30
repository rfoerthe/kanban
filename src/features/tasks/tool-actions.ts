"use server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { idSchema, titleSchema, versionSchema } from "@/lib/validation";
import { requireAuth, requireRole } from "@/features/auth/session";
import { editableBoards, eligibleAssignees, visibleTasks } from "@/features/boards/access";
import { writableTask } from "./access";
import { record } from "./history";
import { createInside, editInside } from "./service";
import { copyInside } from "./copy";
import { changeTool, uploadFile } from "./tools";
import { archiveInside } from "./archive";
import { taskToolSchema, bulkSchema, type TaskTool, type BulkTool } from "./tools-schema";
import { refreshTasks } from "./revalidate";
import { audit } from "@/features/boards/management";

export async function updateTool(id: string, version: number, input: TaskTool) {
  const user = await requireRole(["ADMIN", "USER"]);
  const task = await changeTool(
    user,
    idSchema.parse(id),
    versionSchema.parse(version),
    taskToolSchema.parse(input)
  );
  refreshTasks();
  return task;
}

export async function uploadAttachment(id: string, version: number, file: File) {
  const user = await requireRole(["ADMIN", "USER"]);
  await uploadFile(user, idSchema.parse(id), versionSchema.parse(version), file);
  refreshTasks();
}

export async function watchTask(id: string, watch: boolean) {
  const user = await requireAuth();
  const taskId = idSchema.parse(id);
  await prisma.$transaction(async (tx) => {
    await tx.task.findFirstOrThrow({
      where: { id: taskId, ...visibleTasks(user), archivedAt: null },
      select: { id: true },
    });
    const key = { taskId, userId: user.id, kind: "WATCH" };
    if (z.boolean().parse(watch))
      await tx.taskPerson.upsert({ where: { taskId_userId_kind: key }, create: key, update: {} });
    else await tx.taskPerson.deleteMany({ where: key });
  });
  refreshTasks();
}

export async function copyTask(id: string, version: number, title: string, target?: string) {
  const user = await requireRole(["ADMIN", "USER"]);
  const copy = await prisma.$transaction(async (tx) => {
    const task = await writableTask(tx, user, idSchema.parse(id), versionSchema.parse(version));
    const columnId = idSchema.optional().parse(target);
    if (columnId) {
      if (!task.column) throw new Error("Choose the same board");
      await tx.column.findFirstOrThrow({ where: { id: columnId, boardId: task.column.board.id } });
    }
    return copyInside(
      tx,
      user,
      task,
      titleSchema.parse(title),
      undefined,
      columnId ?? task.columnId
    );
  });
  refreshTasks();
  return copy.id;
}

export async function bulkEdit(items: { id: string; version: number }[], input: BulkTool) {
  const user = await requireRole(["ADMIN", "USER"]);
  const rows = z
    .array(z.strictObject({ id: idSchema, version: versionSchema }))
    .min(1)
    .max(100)
    .parse(items);
  const action = bulkSchema.parse(input);
  await prisma.$transaction(
    async (tx) => {
      for (const { id, version } of rows) {
        if (action.type === "archive") await archiveInside(tx, user, id, version);
        else if (
          !(await editInside(
            tx,
            user,
            id,
            version,
            action.type === "mine" ? { assigneeId: user.id } : { priority: action.priority }
          ))
        )
          throw new Error("Stale task");
      }
    },
    { timeout: 30000 }
  );
  refreshTasks();
}

export async function emptyTrashItem(id: string, version: number) {
  const user = await requireRole(["ADMIN"]);
  await prisma.$transaction(async (tx) => {
    await tx.task.delete({
      where: {
        id: idSchema.parse(id),
        version: versionSchema.parse(version),
        trashedAt: { not: null },
      },
    });
    await tx.label.deleteMany({ where: { tasks: { none: {} } } });
    await audit(user, "TASK_PURGED", id, tx);
  });
  refreshTasks();
}

export async function relationChoices(id: string, query: string) {
  const user = await requireRole(["ADMIN", "USER"]);
  const taskId = idSchema.parse(id);
  const q = z.string().trim().max(200).parse(query);
  return prisma.$transaction(async (tx) => {
    const task = await writableTask(tx, user, taskId);
    return tx.task.findMany({
      where: {
        id: { not: taskId },
        archivedAt: null,
        adminOnly: task.adminOnly,
        ...(task.column ? { column: { boardId: task.column.board.id } } : { columnId: null }),
        ...(q
          ? {
              OR: [
                { title: { contains: q } },
                ...(/^KAN-\d{1,9}$/i.test(q) ? [{ ticket: { number: Number(q.slice(4)) } }] : []),
              ],
            }
          : {}),
      },
      select: { id: true, title: true, ticket: { select: { number: true } } },
      orderBy: { updatedAt: "desc" },
      take: 40,
    });
  });
}

export async function destinationColumns(id: string) {
  const user = await requireRole(["ADMIN", "USER"]);
  return prisma.column.findMany({
    where: { boardId: idSchema.parse(id), board: editableBoards(user) },
    orderBy: { position: "asc" },
    select: {
      id: true,
      title: true,
      wipLimit: true,
      hardLimit: true,
      allowedFrom: true,
      requireReady: true,
      _count: { select: { tasks: { where: { archivedAt: null } } } },
    },
  });
}

export async function addSubtask(parentId: string, version: number, title: string) {
  const user = await requireRole(["ADMIN", "USER"]);
  const id = await prisma.$transaction(async (tx) => {
    const parent = await writableTask(
      tx,
      user,
      idSchema.parse(parentId),
      versionSchema.parse(version)
    );
    const destination = parent.column
      ? await tx.column.findFirstOrThrow({
          where: { boardId: parent.column.board.id, category: "TODO" },
          orderBy: { position: "asc" },
        })
      : null;
    const child = await createInside(
      tx,
      user,
      destination?.id ?? null,
      {
        title: titleSchema.parse(title),
        priority: parent.priority,
        description: null,
        assigneeId: null,
      },
      parent.adminOnly
    );
    await tx.taskLink.create({ data: { taskId: child.id, kind: "PARENT", targetId: parent.id } });
    await tx.task.update({
      where: { id: parent.id, version },
      data: { updatedById: user.id, version: { increment: 1 } },
    });
    await record(tx, user, parent.id, [
      { eventType: "LINK", newValue: "KAN-" + child.ticket?.number },
    ]);
    return child.id;
  });
  refreshTasks();
  return id;
}

export async function mentionOptions(id: string, prefix: string) {
  const actor = await requireRole(["ADMIN", "USER"]);
  const taskId = idSchema.parse(id);
  const query = z.string().max(128).parse(prefix);
  return prisma.$transaction(async (tx) => {
    const task = await writableTask(tx, actor, taskId);
    const scope = task.adminOnly
      ? { role: "ADMIN" as const }
      : task.column?.board.visibility === "RESTRICTED"
        ? eligibleAssignees(task.column.board.id)
        : {};
    return tx.user.findMany({
      where: { ...scope, id: { not: actor.id }, username: { startsWith: query } },
      select: { id: true, username: true, firstName: true, lastName: true },
      orderBy: { username: "asc" },
      take: 6,
    });
  });
}
