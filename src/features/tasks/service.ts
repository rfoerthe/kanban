import "server-only";
import { prisma } from "@/lib/db/client";
import type { Prisma } from "@/generated/prisma/client";
import type { SafeUser } from "@/lib/types";
import { closeTaskGap, insertTaskAt } from "@/lib/db/order";
import { editableBoards, eligibleAssignees } from "@/features/boards/access";
import { writableTask } from "./access";
import { completion, columnStatus } from "./lifecycle";
import { labelScope, moveLabels } from "./labels";
import { checkEntry, closeBlock, detachRelations, startTime, visit, withBoard } from "./flow";
import { applyRules } from "@/features/automation/engine";
import { taskInclude } from "./projection";
import type { TaskInput } from "./schemas";
import { record, changes, placement } from "./history";

type Tx = Prisma.TransactionClient;
type Destination =
  { boardId: string; targetColumnId?: string } | { columnId: string; position: number } | null;

async function canAssign(tx: Tx, boardId: string, assigneeId: string) {
  return !!(await tx.user.findFirst({
    where: { id: assigneeId, ...eligibleAssignees(boardId) },
    select: { id: true },
  }));
}

export async function nextBacklogRank(tx: Tx, adminOnly = false) {
  return (
    ((
      await tx.task.aggregate({
        where: { columnId: null, archivedAt: null, adminOnly },
        _max: { backlogRank: true },
      })
    )._max.backlogRank ?? 0) + 1
  );
}

export function addTask(user: SafeUser, columnId: string | null, data: TaskInput) {
  return prisma.$transaction((tx) => createInside(tx, user, columnId, data));
}

export async function createInside(
  tx: Tx,
  user: SafeUser,
  columnId: string | null,
  data: TaskInput,
  adminOnly = false
) {
  if (adminOnly && (columnId || user.role !== "ADMIN")) throw new Error("Forbidden");
  if (adminOnly && data.assigneeId)
    await tx.user.findFirstOrThrow({
      where: { id: data.assigneeId, role: "ADMIN" },
      select: { id: true },
    });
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
  if (column) await checkEntry(tx, column);
  const status = column ? columnStatus(column.category) : (data.status ?? "OPEN");
  const position = columnId ? await tx.task.count({ where: { columnId, archivedAt: null } }) : 0;
  const task = await tx.task.create({
    data: {
      ...data,
      columnId,
      adminOnly,
      backlogRank: columnId ? 0 : await nextBacklogRank(tx, adminOnly),
      status,
      position,
      description: data.description || null,
      dueDate: data.dueDate ? new Date(data.dueDate) : null,
      startedAt: column ? startTime(column.category) : null,
      completedAt: completion(status),
      createdById: user.id || null,
      updatedById: user.id || null,
    },
    include: taskInclude,
  });
  const saved = await applyRules(tx, task, user, "CREATED");
  await visit(tx, saved, column, status === "DONE");
  await record(tx, user, task.id, changes(null, saved));
  return saved;
}

export function editTask(user: SafeUser, id: string, version: number, patch: Partial<TaskInput>) {
  return prisma.$transaction((tx) => editInside(tx, user, id, version, patch));
}

export async function editInside(
  tx: Tx,
  user: SafeUser,
  id: string,
  version: number,
  patch: Partial<TaskInput>
) {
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
    patch.dueDate === undefined ? previous.dueDate : patch.dueDate ? new Date(patch.dueDate) : null;
  const unchanged = (["title", "description", "priority", "assigneeId", "status"] as const).every(
    (field) => patch[field] === undefined || patch[field] === previous[field]
  );
  if (unchanged && dueDate?.getTime() === previous.dueDate?.getTime()) return previous;
  if (patch.dueDate && dueDate && previous.plannedAt && previous.plannedAt > dueDate)
    throw new Error("Due date before planned start");
  if (patch.assigneeId)
    await tx.taskPerson.deleteMany({
      where: { taskId: id, userId: patch.assigneeId, kind: "ASSIGNEE" },
    });
  const closing = patch.status !== undefined && patch.status !== "OPEN";
  if (closing && previous.blockedAt) await closeBlock(tx, id);
  const task = await tx.task.update({
    where: { id, version },
    data: {
      ...patch,
      ...(closing && { blockedAt: null, blockReason: null }),
      ...(patch.status !== undefined &&
        patch.status !== previous.status &&
        patch.status !== "DONE" && { startedAt: null }),
      dueDate,
      version: { increment: 1 },
      updatedById: user.id || null,
      completedAt: completion(patch.status ?? previous.status, previous.completedAt),
    },
    include: taskInclude,
  });
  if (previous.status !== task.status) await visit(tx, task, null, task.status === "DONE");
  await record(tx, user, id, changes(previous, task));
  return task;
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
              where: {
                boardId: destination.boardId,
                id: destination.targetColumnId,
                board: editableBoards(user),
              },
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
    if (target) await checkEntry(tx, target, previous);
    if (!isDrag) {
      await detachRelations(tx, id, target?.board, !target && restrictedSource);
      if (!previous.column) {
        const scope = previous.adminOnly ? "admins" : "team";
        await tx.pulse.upsert({
          where: { scope },
          create: { scope, revision: 1 },
          update: { revision: { increment: 1 } },
        });
      }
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
    if (status === "DONE" && previous.blockedAt) await closeBlock(tx, id);
    const task = await tx.task.update({
      where: { id, version },
      data: {
        columnId: target?.id ?? null,
        backlogRank: target ? 0 : await nextBacklogRank(tx, restrictedSource),
        startedAt: target
          ? previous.columnId === target.id
            ? previous.startedAt
            : startTime(target.category, previous)
          : previous.startedAt,
        ...(status === "DONE" && { blockedAt: null, blockReason: null }),
        position,
        status,
        adminOnly: !target && restrictedSource,
        assigneeId: clearAssignee ? null : previous.assigneeId,
        completedAt: completion(status, previous.completedAt),
        version: { increment: 1 },
        updatedById: user.id || null,
      },
      include: taskInclude,
    });
    const entered = previous.columnId !== task.columnId;
    const saved = entered
      ? await applyRules(tx, task, user, status === "DONE" ? "COMPLETED" : "MOVED")
      : task;
    if (entered) await visit(tx, saved, target, previous.status !== "DONE" && status === "DONE");
    await record(tx, user, id, [
      {
        eventType: !target ? "BOARD_REMOVED" : isDrag ? "MOVED" : "BOARD_ASSIGNED",
        oldValue: placement(previous),
        newValue: placement(task),
      },
      ...changes(previous, saved),
    ]);
    return saved;
  });
}
