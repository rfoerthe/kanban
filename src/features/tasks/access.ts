import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { editableTasks } from "@/features/boards/access";
import type { SafeUser } from "@/lib/types";
import { taskInclude } from "./projection";

export async function writableTask(
  tx: Prisma.TransactionClient,
  user: SafeUser,
  id: string,
  version?: number
) {
  const task = await tx.task.findFirst({
    where: { id, ...editableTasks(user), archivedAt: null },
    include: taskInclude,
  });
  if (!task || task.position === null) throw new Error("Task unavailable");
  if (version !== undefined && task.version !== version)
    throw new Error("Task has changed. Reload and try again.");
  return { ...task, position: task.position };
}
