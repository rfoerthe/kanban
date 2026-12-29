import "server-only";
import { prisma } from "@/lib/db/client";
import { closeTaskGap } from "@/lib/db/order";
import type { SafeUser } from "@/lib/types";
import { editableTasks } from "@/features/boards/access";
import { writableTask } from "./access";
import { taskInclude } from "./projection";
import { changes, record } from "./history";
import { columnStatus, completion } from "./lifecycle";

export function archive(user: SafeUser, id: string, version: number) {
  return prisma.$transaction(async (tx) => {
    const { columnId, position } = await writableTask(tx, user, id, version);
    const task = await tx.task.update({
      where: { id, version },
      data: {
        archivedAt: new Date(),
        position: null,
        version: { increment: 1 },
        updatedById: user.id,
      },
      include: taskInclude,
    });
    if (columnId) await closeTaskGap(tx, columnId, position);
    await record(tx, user, id, [{ eventType: "ARCHIVED" }]);
    return task;
  });
}

export function restore(user: SafeUser, id: string, version: number) {
  return prisma.$transaction(async (tx) => {
    const previous = await tx.task.findFirstOrThrow({
      where: { id, version, ...editableTasks(user), archivedAt: { not: null } },
      include: taskInclude,
    });
    const { columnId } = previous;
    const column = columnId ? await tx.column.findUniqueOrThrow({ where: { id: columnId } }) : null;
    const status = column ? columnStatus(column.category) : previous.status;
    const position = columnId ? await tx.task.count({ where: { columnId, archivedAt: null } }) : 0;
    const task = await tx.task.update({
      where: { id, version },
      data: {
        archivedAt: null,
        position,
        status,
        completedAt: completion(status, previous.completedAt),
        version: { increment: 1 },
        updatedById: user.id,
      },
      include: taskInclude,
    });
    await record(tx, user, id, [{ eventType: "RESTORED" }, ...changes(previous, task)]);
    return task;
  });
}
