import "server-only";
import { prisma } from "@/lib/db/client";
import type { Prisma } from "@/generated/prisma/client";
import type { SafeUser } from "@/lib/types";
import { closeTaskGap, insertTaskAt } from "@/lib/db/order";
import { editableBoards, eligibleAssignees } from "@/features/boards/access";
import { writableTask } from "./access";
import { completion, columnStatus } from "./lifecycle";
import { labelScope, moveLabels } from "./labels";
import { taskInclude } from "./projection";
import type { TaskInput } from "./schemas";
import { record, changes, placement } from "./history";

type Tx = Prisma.TransactionClient;
type Destination = { boardId: string } | { columnId: string; position: number } | null;

async function canAssign(tx: Tx, boardId: string, assigneeId: string) {
  return !!(await tx.user.findFirst({
    where: { id: assigneeId, ...eligibleAssignees(boardId) },
    select: { id: true },
  }));
}

const withBoard = { board: { select: { id: true, visibility: true } } } as const;

export function addTask(user: SafeUser, columnId: string | null, data: TaskInput) {
  return prisma.$transaction(async (tx) => {
    const column = columnId
      ? await tx.column.findFirstOrThrow({
          where: { id: columnId, board: editableBoards(user) },
          include: withBoard,
        })
      : null;
    if (
      column?.board.visibility === "RESTRICTED" &&
      data.assigneeId &&
      !(await canAssign(tx, column.boardId, data.assigneeId))
    ) {
      throw new Error("Assignee cannot access this board");
    }
    const status = column ? columnStatus(column.category) : (data.status ?? "OPEN");
    const position = columnId ? await tx.task.count({ where: { columnId, archivedAt: null } }) : 0;
    const task = await tx.task.create({
      data: {
        ...data,
        columnId,
        status,
        position,
        description: data.description || null,
        dueDate: data.dueDate ? new Date(data.dueDate) : null,
        completedAt: completion(status),
        createdById: user.id,
        updatedById: user.id,
      },
      include: taskInclude,
    });
    await record(tx, user, task.id, changes(null, task));
    return task;
  });
}

export function editTask(user: SafeUser, id: string, version: number, patch: Partial<TaskInput>) {
  return prisma.$transaction(async (tx) => {
    const previous = await writableTask(tx, user, id);
    // A competing edit is an expected form outcome. Keep the draft in the
    // browser and return the refreshed server data with the action response.
    if (previous.version !== version) return null;
    if (previous.columnId && patch.status !== undefined && patch.status !== previous.status) {
      throw new Error("Move the task to change its board status.");
    }
    if (
      previous.column?.board.visibility === "RESTRICTED" &&
      patch.assigneeId &&
      !(await canAssign(tx, previous.column.board.id, patch.assigneeId))
    ) {
      throw new Error("Assignee cannot access this board");
    }
    if (
      previous.adminOnly &&
      patch.assigneeId &&
      !(await tx.user.findFirst({
        where: { id: patch.assigneeId, role: "ADMIN" },
        select: { id: true },
      }))
    )
      throw new Error("This task is visible to administrators only.");
    const dueDate =
      patch.dueDate === undefined
        ? previous.dueDate
        : patch.dueDate
          ? new Date(patch.dueDate)
          : null;
    const unchanged = (["title", "description", "priority", "assigneeId", "status"] as const).every(
      (field) => patch[field] === undefined || patch[field] === previous[field]
    );
    if (unchanged && dueDate?.getTime() === previous.dueDate?.getTime()) return previous;
    const task = await tx.task.update({
      where: { id, version },
      data: {
        ...patch,
        dueDate,
        version: { increment: 1 },
        updatedById: user.id,
        completedAt: completion(patch.status ?? previous.status, previous.completedAt),
      },
      include: taskInclude,
    });
    await record(tx, user, id, changes(previous, task));
    return task;
  });
}

export function removeTask(user: SafeUser, id: string, version: number) {
  return prisma.$transaction(async (tx) => {
    const { columnId, position, labels } = await writableTask(tx, user, id, version);
    await tx.task.delete({ where: { id, version } });
    if (labels.length) {
      await tx.label.deleteMany({
        where: { id: { in: labels.map(({ label }) => label.id) }, tasks: { none: {} } },
      });
    }
    if (columnId) await closeTaskGap(tx, columnId, position);
  });
}

export function placeTask(user: SafeUser, id: string, version: number, destination: Destination) {
  return prisma.$transaction(async (tx) => {
    const previous = await writableTask(tx, user, id, version);
    const target =
      destination === null
        ? null
        : "columnId" in destination
          ? await tx.column.findFirstOrThrow({
              where: { id: destination.columnId, board: editableBoards(user) },
              include: withBoard,
            })
          : await tx.column.findFirstOrThrow({
              where: { boardId: destination.boardId, board: editableBoards(user) },
              include: withBoard,
              orderBy: { position: "asc" },
            });
    const isDrag = destination && "position" in destination;
    if (isDrag && (!previous.column || previous.column.board.id !== target?.boardId)) {
      throw new Error("Choose a board to transfer a task.");
    }
    if (
      (!target && !previous.column) ||
      (destination &&
        "boardId" in destination &&
        destination.boardId === previous.column?.board.id) ||
      (isDrag && target?.id === previous.columnId && destination.position === previous.position)
    ) {
      return previous;
    }

    const restrictedSource = previous.column?.board.visibility === "RESTRICTED";
    if (restrictedSource && !isDrag && user.role !== "ADMIN") {
      throw new Error("Only an administrator can transfer tasks out of a restricted board.");
    }
    let clearAssignee = false;
    if (previous.assigneeId && target?.board.visibility === "RESTRICTED") {
      clearAssignee = !(await canAssign(tx, target.boardId, previous.assigneeId));
    } else if (previous.assigneeId && !target && restrictedSource) {
      clearAssignee = !(await tx.user.findFirst({
        where: { id: previous.assigneeId, role: "ADMIN" },
        select: { id: true },
      }));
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
        position = await tx.task.count({ where: { columnId: target.id, archivedAt: null } });
      }
    }
    if (!isDrag && previous.labels.length) {
      await moveLabels(tx, { id }, labelScope(target?.board, !target && restrictedSource));
    }
    const status = target ? columnStatus(target.category) : previous.status;
    const task = await tx.task.update({
      where: { id, version },
      data: {
        columnId: target?.id ?? null,
        position,
        status,
        adminOnly: !target && restrictedSource,
        assigneeId: clearAssignee ? null : previous.assigneeId,
        completedAt: completion(status, previous.completedAt),
        version: { increment: 1 },
        updatedById: user.id,
      },
      include: taskInclude,
    });
    await record(tx, user, id, [
      {
        eventType: !target ? "BOARD_REMOVED" : isDrag ? "MOVED" : "BOARD_ASSIGNED",
        oldValue: placement(previous),
        newValue: placement(task),
      },
      ...changes(previous, task),
    ]);
    return task;
  });
}
