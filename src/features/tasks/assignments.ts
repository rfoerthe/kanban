import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { SafeUser } from "@/lib/types";
import { recordMany } from "./history";

// Called inside the same transaction that changes a user's access.
export async function clearAssignments(
  tx: Prisma.TransactionClient,
  actor: SafeUser,
  where: Prisma.TaskWhereInput,
  options: { alreadyVersioned?: boolean } = {}
) {
  const affected = await tx.task.findMany({
    where,
    select: { id: true, assignee: { select: { id: true, username: true } } },
  });
  if (!affected.length) return;
  await tx.task.updateMany({
    where,
    data: {
      assigneeId: null,
      updatedById: actor.id,
      ...(options.alreadyVersioned ? {} : { version: { increment: 1 } }),
    },
  });
  await recordMany(
    tx,
    actor,
    affected.map((task) => ({
      taskId: task.id,
      eventType: "ASSIGNEE_CHANGED",
      oldValue: task.assignee,
    }))
  );
}
