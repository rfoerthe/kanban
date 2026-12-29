import "server-only";
import { prisma } from "@/lib/db/client";
import type { Prisma } from "@/generated/prisma/client";
import type { SafeUser } from "@/lib/types";
import { closeTaskGap, insertTaskAt } from "@/lib/db/order";
import { completion, columnStatus } from "./lifecycle";
import { taskInclude } from "./projection";
import type { TaskInput } from "./schemas";
import { record, changes, placement } from "./history";

type Tx = Prisma.TransactionClient;
type Destination = { boardId: string } | { columnId: string; position: number } | null;

async function currentTask(tx: Tx, id: string, version: number) {
  const task = await tx.task.findUniqueOrThrow({ where: { id }, include: taskInclude });
  if (task.version !== version) throw new Error("Task has changed. Reload and try again.");
  return task;
}

export function addTask(user: SafeUser, columnId: string | null, data: TaskInput) {
  return prisma.$transaction(async (tx) => {
    const column = columnId ? await tx.column.findUniqueOrThrow({ where: { id: columnId } }) : null;
    const status = column ? columnStatus(column.category) : data.status ?? "OPEN";
    const position = columnId ? await tx.task.count({ where: { columnId } }) : 0;
    const task = await tx.task.create({
      data: {
        ...data, columnId, status, position, description: data.description || null,
        dueDate: data.dueDate ? new Date(data.dueDate) : null,
        completedAt: completion(status), createdById: user.id, updatedById: user.id,
      },
      include: taskInclude,
    });
    await record(tx, user, task.id, changes(null, task));
    return task;
  });
}

export function editTask(user: SafeUser, id: string, version: number, patch: Partial<TaskInput>) {
  return prisma.$transaction(async (tx) => {
    const previous = await currentTask(tx, id, version);
    if (previous.columnId && patch.status !== undefined && patch.status !== previous.status) {
      throw new Error("Move the task to change its board status.");
    }
    const dueDate = patch.dueDate === undefined ? previous.dueDate : patch.dueDate ? new Date(patch.dueDate) : null;
    const unchanged = (["title", "description", "priority", "assigneeId", "status"] as const)
      .every((field) => patch[field] === undefined || patch[field] === previous[field]);
    if (unchanged && dueDate?.getTime() === previous.dueDate?.getTime()) return previous;
    const task = await tx.task.update({
      where: { id, version },
      data: {
        ...patch, dueDate, version: { increment: 1 }, updatedById: user.id,
        completedAt: completion(patch.status ?? previous.status, previous.completedAt),
      },
      include: taskInclude,
    });
    await record(tx, user, id, changes(previous, task));
    return task;
  });
}

export function removeTask(id: string, version: number) {
  return prisma.$transaction(async (tx) => {
    const { columnId, position } = await currentTask(tx, id, version);
    await tx.task.delete({ where: { id, version } });
    if (columnId) await closeTaskGap(tx, columnId, position);
  });
}

export function placeTask(user: SafeUser, id: string, version: number, destination: Destination) {
  return prisma.$transaction(async (tx) => {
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
    await record(tx, user, id, [
      {
        eventType: !target ? "BOARD_REMOVED" : isDrag ? "MOVED" : "BOARD_ASSIGNED",
        oldValue: placement(previous), newValue: placement(task),
      },
      ...changes(previous, task),
    ]);
    return task;
  });
}
