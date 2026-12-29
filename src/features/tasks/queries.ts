"use server";

import { prisma } from "@/lib/db/client";
import { requireAuth } from "@/features/auth/session";
import { idSchema } from "@/lib/validation";
import { taskInclude } from "./projection";

export async function getTaskHistory(taskId: string) {
  await requireAuth();
  return prisma.taskHistory.findMany({
    where: { taskId: idSchema.parse(taskId) }, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
}

export async function getBacklogTasks() {
  await requireAuth();
  return prisma.task.findMany({ orderBy: [{ createdAt: "desc" }, { id: "desc" }], include: taskInclude });
}
