import "server-only";
import type { BoardVisibility, ColumnCategory, SafeUser } from "@/lib/types";
import { prisma } from "@/lib/db/client";
import { closeColumnGap, reorderColumn } from "@/lib/db/order";
import { labelScope, moveLabels } from "@/features/tasks/labels";
import { clearAssignments } from "@/features/tasks/assignments";
import { recordMany, placement } from "@/features/tasks/history";
import { columnStatus, completion } from "@/features/tasks/lifecycle";
import { groupsSchema } from "./schemas";
import type { Policy } from "./schemas";
import { checkReady, closeBlock, startTime, visit, WorkflowError } from "@/features/tasks/flow";
import { assertManagement, audit } from "./management";
import { columns } from "./projection";

export function addBoard(
  actor: SafeUser,
  title: string,
  visibility: BoardVisibility,
  german = false
) {
  return prisma.$transaction(async (tx) => {
    const board = await tx.board.create({
      data: {
        title,
        visibility,
        columns: {
          create: [
            { title: german ? "Zu erledigen" : "To Do", category: "TODO", position: 0 },
            {
              title: german ? "In Bearbeitung" : "In Progress",
              category: "IN_PROGRESS",
              position: 1,
            },
            { title: german ? "Erledigt" : "Done", category: "DONE", position: 2 },
          ],
        },
      },
      include: { columns },
    });
    await audit(actor, "BOARD_CREATED", board.id, tx);
    return board;
  });
}

export function renameBoard(actor: SafeUser, id: string, title: string) {
  return prisma.$transaction(async (tx) => {
    await assertManagement(tx, actor, id);
    const board = await tx.board.update({ where: { id }, data: { title } });
    await audit(actor, "BOARD_RENAMED", id, tx);
    return board;
  });
}

export function removeBoard(user: SafeUser, boardId: string) {
  return prisma.$transaction(async (tx) => {
    const board = await tx.board.findUniqueOrThrow({ where: { id: boardId } });
    const where = { column: { boardId } };
    const tasks = await tx.task.findMany({
      where,
      select: {
        id: true,
        position: true,
        column: {
          select: {
            id: true,
            title: true,
            category: true,
            board: { select: { id: true, title: true, visibility: true } },
          },
        },
      },
    });
    if (tasks.length) {
      if (board.visibility === "RESTRICTED") {
        await moveLabels(tx, where, labelScope(undefined, true));
        await clearAssignments(
          tx,
          user,
          { ...where, assignee: { is: { role: { not: "ADMIN" } } } },
          { alreadyVersioned: true }
        );
      }
      await tx.stageVisit.updateMany({
        where: { boardId, leftAt: null },
        data: { leftAt: new Date() },
      });
      if (board.visibility === "RESTRICTED")
        await tx.taskPerson.deleteMany({
          where: { task: where, user: { role: { not: "ADMIN" } } },
        });
      await tx.notice.deleteMany({ where: { task: where } });
      const detach = {
        columnId: null,
        adminOnly: board.visibility === "RESTRICTED",
        version: { increment: 1 },
        updatedById: user.id,
      };
      await tx.task.updateMany({
        where: { ...where, archivedAt: null },
        data: { ...detach, position: 0 },
      });
      await tx.task.updateMany({ where: { ...where, archivedAt: { not: null } }, data: detach });
      const remaining = await tx.task.findMany({
        where: { id: { in: tasks.map((t) => t.id) }, archivedAt: null },
        select: { id: true, startedAt: true, status: true },
      });
      if (remaining.length)
        await tx.stageVisit.createMany({
          data: remaining.map((t) => ({
            taskId: t.id,
            startedAt: t.startedAt,
            title: "Backlog",
            category: t.status === "OPEN" && t.startedAt ? "IN_PROGRESS" : t.status,
            enteredAt: new Date(),
          })),
        });
      await recordMany(
        tx,
        user,
        tasks.map((task) => ({
          taskId: task.id,
          eventType: "BOARD_REMOVED",
          oldValue: placement(task),
        }))
      );
    }
    await tx.board.delete({ where: { id: boardId } });
    await audit(user, "BOARD_DELETED", boardId, tx);
  });
}

type ColumnInput = { title: string; category: ColumnCategory } & Partial<Policy>;

async function checkSources(
  tx: import("@/generated/prisma/client").Prisma.TransactionClient,
  boardId: string,
  input: ColumnInput,
  id?: string
) {
  const ids = input.allowedFrom ?? [];
  if (
    ids.length &&
    (ids.includes(id ?? "") ||
      (await tx.column.count({ where: { boardId, id: { in: ids } } })) !== ids.length)
  )
    throw new WorkflowError("Invalid source column");
}

export function addColumn(actor: SafeUser, boardId: string, input: ColumnInput) {
  return prisma.$transaction(async (tx) => {
    await assertManagement(tx, actor, boardId);
    await checkSources(tx, boardId, input);
    const position = await tx.column.count({ where: { boardId } });
    const saved = await tx.column.create({
      data: { boardId, position, ...input },
      include: columns.include,
    });
    await audit(actor, "COLUMN_CREATED", saved.id, tx);
    return saved;
  });
}

export function editColumn(user: SafeUser, columnId: string, input: ColumnInput) {
  return prisma.$transaction(async (tx) => {
    const previous = await tx.column.findUniqueOrThrow({ where: { id: columnId } });
    await assertManagement(tx, user, previous.boardId);
    await checkSources(tx, previous.boardId, input, columnId);
    const column = await tx.column.update({
      where: { id: columnId },
      data: input,
      include: { board: true },
    });
    if (previous.category !== column.category || column.waiting !== previous.waiting) {
      const tasks = await tx.task.findMany({ where: { columnId, archivedAt: null } });
      const { board } = column;
      if (
        column.category === "IN_PROGRESS" &&
        board.hardLimit &&
        board.wipLimit &&
        (await tx.task.count({
          where: { archivedAt: null, column: { boardId: board.id, category: "IN_PROGRESS" } },
        })) > board.wipLimit
      )
        throw new WorkflowError("Board WIP limit");
      const status = columnStatus(column.category);
      const now = new Date();
      for (const task of tasks) {
        if (column.requireReady && previous.category !== column.category)
          await checkReady(tx, task);
        if (status === "DONE" && task.blockedAt) await closeBlock(tx, task.id, now);
        const changed = await tx.task.update({
          where: { id: task.id, version: task.version },
          data: {
            status,
            startedAt:
              previous.category === column.category
                ? task.startedAt
                : startTime(column.category, task, now),
            ...(status === "DONE" && { blockedAt: null, blockReason: null }),
            completedAt: completion(status, task.completedAt),
            updatedById: user.id,
            version: { increment: 1 },
          },
        });
        await visit(tx, changed, column, status === "DONE" && task.status !== "DONE", now);
      }
      await recordMany(
        tx,
        user,
        tasks.map((task) => ({
          taskId: task.id,
          eventType: task.status !== status ? "STATUS_CHANGED" : "DETAILS",
          oldValue: task.status !== status ? task.status : previous.category,
          newValue: task.status !== status ? status : column.category,
        }))
      );
    }
    await audit(user, "COLUMN_UPDATED", columnId, tx);
    return tx.column.findUniqueOrThrow({ where: { id: columnId }, include: columns.include });
  });
}

export function removeColumn(actor: SafeUser, columnId: string) {
  return prisma.$transaction(async (tx) => {
    await assertManagement(tx, actor, columnId, true);
    if (await tx.task.count({ where: { columnId } })) throw new Error("Move all tasks first.");
    const { boardId, position, board } = await tx.column.findUniqueOrThrow({
      where: { id: columnId },
      include: { board: { include: { columns: true } } },
    });
    if (board.columns.some((c) => Array.isArray(c.allowedFrom) && c.allowedFrom.includes(columnId)))
      throw new WorkflowError("Remove this source from transition rules first.");
    const groups = groupsSchema.parse(board.wipGroups ?? []);
    if (groups.some((g) => g.columns.includes(columnId)))
      throw new WorkflowError("Remove this column from WIP groups first.");
    if (await tx.automation.count({ where: { columnId } }))
      throw new WorkflowError("Remove affected rules first.");
    await tx.column.delete({ where: { id: columnId } });
    await closeColumnGap(tx, boardId, position);
    await audit(actor, "COLUMN_DELETED", columnId, tx);
  });
}

export function moveColumn(actor: SafeUser, columnId: string, target: number) {
  return prisma.$transaction(async (tx) => {
    await assertManagement(tx, actor, columnId, true);
    await reorderColumn(tx, columnId, target);
    await audit(actor, "COLUMN_MOVED", columnId, tx);
  });
}
