import "server-only";
import { eligibleAssignees } from "@/features/boards/access";
import { groupsSchema } from "@/features/boards/schemas";
import type { Board, Column, Prisma, Task } from "@/generated/prisma/client";

type Tx = Prisma.TransactionClient;
export const withBoard = { board: true } as const;
type Target = Column & { board: Board };

export class WorkflowError extends Error {}

// Check capacity inside the rank transaction, including direct creation, transfers and restores.
export async function checkEntry(tx: Tx, target: Target, task?: Task, restoring = false) {
  if (task?.columnId === target.id && !restoring) return;
  if (
    !restoring &&
    Array.isArray(target.allowedFrom) &&
    target.allowedFrom.length &&
    !target.allowedFrom.includes(task?.columnId ?? "")
  ) {
    throw new WorkflowError("This transition is not allowed.");
  }
  if (
    target.hardLimit &&
    target.wipLimit &&
    (await tx.task.count({
      where: { columnId: target.id, archivedAt: null },
    })) >= target.wipLimit
  )
    throw new WorkflowError("The column WIP limit has been reached.");
  const { board } = target;
  for (const group of groupsSchema.parse(board.wipGroups ?? [])) {
    if (
      !group.hard ||
      !group.columns.includes(target.id) ||
      (!restoring && task?.columnId && group.columns.includes(task.columnId))
    )
      continue;
    if (
      (await tx.task.count({ where: { columnId: { in: group.columns }, archivedAt: null } })) >=
      group.limit
    )
      throw new WorkflowError("The group WIP limit has been reached.");
  }
  const inProgress =
    board.hardLimit &&
    board.wipLimit &&
    target.category === "IN_PROGRESS" &&
    task?.columnId &&
    !restoring &&
    (await tx.column.findFirst({
      where: { id: task.columnId, boardId: board.id, category: "IN_PROGRESS" },
      select: { id: true },
    }));
  if (
    !inProgress &&
    target.category === "IN_PROGRESS" &&
    board.hardLimit &&
    board.wipLimit &&
    (await tx.task.count({
      where: {
        id: { not: task?.id },
        archivedAt: null,
        column: { boardId: board.id, category: "IN_PROGRESS" },
      },
    })) >= board.wipLimit
  ) {
    throw new WorkflowError("The board WIP limit has been reached.");
  }
  if (target.requireReady && !task)
    throw new WorkflowError("Complete the work in a previous column first.");
  if (target.requireReady && task) await checkReady(tx, task);
}

export async function checkReady(tx: Tx, task: Task) {
  if (
    task.blockedAt ||
    (await tx.checklistItem.count({ where: { taskId: task.id, done: false } })) ||
    (await tx.taskLink.count({
      where: {
        OR: [
          { taskId: task.id, kind: "DEPENDS", target: { status: { not: "DONE" } } },
          { targetId: task.id, kind: "PARENT", task: { status: { not: "DONE" } } },
        ],
      },
    }))
  )
    throw new WorkflowError(
      "Resolve blocks, incomplete checklists, subtasks and dependencies first."
    );
}

export function startTime(category: Column["category"], previous?: Task, now = new Date()) {
  if (category === "TODO") return null;
  if (category === "DONE") return previous?.startedAt ?? null;
  return previous?.status === "OPEN" && previous.startedAt ? previous.startedAt : now;
}

export async function closeVisit(tx: Tx, taskId: string, now: Date) {
  await tx.stageVisit.updateMany({ where: { taskId, leftAt: null }, data: { leftAt: now } });
}

export async function visit(
  tx: Tx,
  task: Task,
  column: Column | null,
  finished = false,
  now = new Date()
) {
  const boundary = finished && task.completedAt ? task.completedAt : now;
  await closeVisit(tx, task.id, boundary);
  if (task.archivedAt) return;
  const category =
    column?.category ?? (task.status === "OPEN" && task.startedAt ? "IN_PROGRESS" : task.status);
  await tx.stageVisit.create({
    data: {
      taskId: task.id,
      columnId: column?.id,
      boardId: column?.boardId,
      title: column?.title ?? "Backlog",
      category,
      waiting: column?.waiting ?? false,
      enteredAt: boundary,
      startedAt: task.startedAt,
      finished,
    },
  });
}

export async function closeBlock(tx: Tx, taskId: string, end = new Date()) {
  await tx.blockPeriod.updateMany({ where: { taskId, end: null }, data: { end } });
}

export async function detachRelations(
  tx: Tx,
  taskId: string,
  board: Board | undefined,
  adminOnly: boolean
) {
  // Relationships must never reveal work from another board after a transfer.
  await tx.taskLink.deleteMany({ where: { OR: [{ taskId }, { targetId: taskId }] } });
  const eligible = adminOnly
    ? { role: "ADMIN" as const }
    : board?.visibility === "RESTRICTED"
      ? eligibleAssignees(board.id)
      : null;
  if (eligible)
    await tx.taskPerson.deleteMany({ where: { taskId, user: { is: { NOT: eligible } } } });
  await tx.notice.deleteMany({ where: { taskId } });
  await tx.delivery.deleteMany({ where: { taskId, sentAt: null } });
}
