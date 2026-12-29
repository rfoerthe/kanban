import "server-only";
import { prisma } from "@/lib/db/client";
import type { Prisma } from "@/generated/prisma/client";
import { requireAuth } from "@/features/auth/session";
import { idSchema } from "@/lib/validation";
import { taskInclude } from "./projection";
import { pageSize, type Filters } from "./filters";

const newest = [
  { createdAt: "desc" },
  { id: "desc" },
] satisfies Prisma.TaskOrderByWithRelationInput[];

export async function getTaskHistory(taskId: string) {
  await requireAuth();
  return prisma.taskHistory.findMany({
    where: { taskId: idSchema.parse(taskId) },
    orderBy: newest,
  });
}

export async function getTaskDetail(id: string) {
  await requireAuth();
  if (!idSchema.safeParse(id).success) return null;
  return prisma.task.findUnique({
    where: { id },
    include: { ...taskInclude, history: { orderBy: newest } },
  });
}

export async function getTaskPage(filters: Filters) {
  const user = await requireAuth();
  const { q, status, board, assignee, priority } = filters;
  const where: Prisma.TaskWhereInput = {
    priority,
    ...(q && { OR: [{ title: { contains: q } }, { description: { contains: q } }] }),
    ...(board && (board === "none" ? { columnId: null } : { column: { boardId: board } })),
    ...(assignee && { assigneeId: assignee === "me" ? user.id : null }),
    ...(status && { status: status === "PLANNED" ? "OPEN" : status }),
    ...(status === "PLANNED" && { AND: { columnId: { not: null } } }),
  };
  return prisma.$transaction(async (tx) => {
    const total = await tx.task.count({ where });
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(filters.page, pages);
    const tasks = await tx.task.findMany({
      where,
      orderBy: newest,
      include: taskInclude,
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    return { tasks, page, pages, total };
  });
}

export type TaskPage = Awaited<ReturnType<typeof getTaskPage>>;
export type TaskDetailData = NonNullable<Awaited<ReturnType<typeof getTaskDetail>>>;
