import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db/client";
import { closeTaskGap } from "@/lib/db/order";
import type { SafeUser } from "@/lib/types";
import { editableTasks } from "@/features/boards/access";
import { writableTask } from "./access";
import { taskInclude } from "./projection";
import { changes, record } from "./history";
import { checkEntry, closeBlock, closeVisit, startTime, visit, withBoard } from "./flow";
import { columnStatus, completion } from "./lifecycle";

export function archive(user: SafeUser, id: string, version: number, trash = false) {
  return prisma.$transaction((tx) => archiveInside(tx, user, id, version, trash));
}

export async function archiveInside(
  tx: Prisma.TransactionClient,
  user: SafeUser,
  id: string,
  version: number,
  trash = false
) {
  const { columnId, position } = await writableTask(tx, user, id, version);
  const now = new Date();
  await closeVisit(tx, id, now);
  await closeBlock(tx, id, now);
  const task = await tx.task.update({
    where: { id, version },
    data: {
      archivedAt: now,
      trashedAt: trash ? now : null,
      blockedAt: null,
      blockReason: null,
      position: null,
      version: { increment: 1 },
      updatedById: user.id || null,
    },
    include: taskInclude,
  });
  if (columnId) await closeTaskGap(tx, columnId, position);
  await record(tx, user, id, [{ eventType: trash ? "TRASHED" : "ARCHIVED" }]);
  return task;
}

export function restore(user: SafeUser, id: string, version: number) {
  return prisma.$transaction(async (tx) => {
    const previous = await tx.task.findFirstOrThrow({
      where: { id, version, ...editableTasks(user), archivedAt: { not: null } },
      include: taskInclude,
    });
    const { columnId } = previous;
    const column = columnId
      ? await tx.column.findUniqueOrThrow({ where: { id: columnId }, include: withBoard })
      : null;
    if (column) await checkEntry(tx, column, previous, true);
    const status = column ? columnStatus(column.category) : previous.status;
    const position = columnId ? await tx.task.count({ where: { columnId, archivedAt: null } }) : 0;
    const task = await tx.task.update({
      where: { id, version },
      data: {
        archivedAt: null,
        trashedAt: null,
        startedAt: column ? startTime(column.category, previous) : previous.startedAt,
        position,
        status,
        completedAt: completion(status, previous.completedAt),
        version: { increment: 1 },
        updatedById: user.id || null,
      },
      include: taskInclude,
    });
    await visit(tx, task, column, status === "DONE" && previous.status !== "DONE");
    await record(tx, user, id, [{ eventType: "RESTORED" }, ...changes(previous, task)]);
    return task;
  });
}
