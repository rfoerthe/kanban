import "server-only";
import type { BoardVisibility, ColumnCategory, SafeUser } from "@/lib/types";
import { prisma } from "@/lib/db/client";
import { closeColumnGap, reorderColumn } from "@/lib/db/order";
import { labelScope, moveLabels } from "@/features/tasks/labels";
import { clearAssignments } from "@/features/tasks/assignments";
import { recordMany, placement } from "@/features/tasks/history";
import { columnStatus, completion } from "@/features/tasks/lifecycle";
import { columns } from "./projection";

export function addBoard(title: string, visibility: BoardVisibility) {
  return prisma.board.create({
    data: {
      title,
      visibility,
      columns: {
        create: [
          { title: "To Do", category: "TODO", position: 0 },
          { title: "In Progress", category: "IN_PROGRESS", position: 1 },
          { title: "Done", category: "DONE", position: 2 },
        ],
      },
    },
    include: { columns },
  });
}

export function renameBoard(id: string, title: string) {
  return prisma.board.update({ where: { id }, data: { title } });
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
  });
}

type ColumnInput = { title: string; category: ColumnCategory };

export function addColumn(boardId: string, input: ColumnInput) {
  return prisma.$transaction(async (tx) => {
    const position = await tx.column.count({ where: { boardId } });
    return tx.column.create({ data: { boardId, position, ...input }, include: columns.include });
  });
}

export function editColumn(user: SafeUser, columnId: string, input: ColumnInput) {
  return prisma.$transaction(async (tx) => {
    await tx.column.update({ where: { id: columnId }, data: input });
    const status = columnStatus(input.category);
    const where = { columnId, archivedAt: null, status: { not: status } };
    const changed = await tx.task.findMany({ where, select: { id: true, status: true } });
    if (changed.length) {
      await tx.task.updateMany({
        where,
        data: {
          status,
          completedAt: completion(status),
          version: { increment: 1 },
          updatedById: user.id,
        },
      });
      await recordMany(
        tx,
        user,
        changed.map((task) => ({
          taskId: task.id,
          eventType: "STATUS_CHANGED",
          oldValue: task.status,
          newValue: status,
        }))
      );
    }
    return tx.column.findUniqueOrThrow({ where: { id: columnId }, include: columns.include });
  });
}

export function removeColumn(columnId: string) {
  return prisma.$transaction(async (tx) => {
    if (await tx.task.count({ where: { columnId } })) throw new Error("Move all tasks first.");
    const { boardId, position } = await tx.column.delete({ where: { id: columnId } });
    await closeColumnGap(tx, boardId, position);
  });
}

export function moveColumn(columnId: string, target: number) {
  return prisma.$transaction((tx) => reorderColumn(tx, columnId, target));
}
