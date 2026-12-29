import "server-only";
import { prisma } from "@/lib/db/client";
import type { Prisma } from "@/generated/prisma/client";
import { requireAuth } from "@/features/auth/session";
import { visibleTasks } from "@/features/boards/access";
import { idSchema } from "@/lib/validation";
import { taskInclude, labelFields } from "./projection";
import { pageSize, type Filters } from "./filters";

const newest = [
  { createdAt: "desc" },
  { id: "desc" },
] satisfies Prisma.TaskOrderByWithRelationInput[];

export async function getTaskHistory(taskId: string) {
  const user = await requireAuth();
  return prisma.taskHistory.findMany({
    where: { taskId: idSchema.parse(taskId), task: visibleTasks(user) },
    orderBy: newest,
  });
}

export async function getTaskDetail(id: string) {
  const user = await requireAuth();
  if (!idSchema.safeParse(id).success) return null;
  return prisma.task.findFirst({
    where: { id, ...visibleTasks(user) },
    include: {
      ...taskInclude,
      history: { orderBy: newest },
      comments: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
    },
  });
}

export async function getVisibleLabels() {
  const user = await requireAuth();
  return prisma.label.findMany({
    where: { tasks: { some: { task: visibleTasks(user) } } },
    select: labelFields,
    orderBy: { nameKey: "asc" },
  });
}

export async function getTaskPage(filters: Filters) {
  const user = await requireAuth();
  const { q, status, board, assignee, priority, view, label } = filters;
  const where: Prisma.TaskWhereInput = {
    AND: [visibleTasks(user), ...(status === "PLANNED" ? [{ columnId: { not: null } }] : [])],
    archivedAt: view === "archive" ? { not: null } : null,
    priority,
    ...(label && { labels: { some: { labelId: label } } }),
    ...(q && { OR: [{ title: { contains: q } }, { description: { contains: q } }] }),
    ...(board && (board === "none" ? { columnId: null } : { column: { boardId: board } })),
    ...(assignee && { assigneeId: assignee === "me" ? user.id : null }),
    ...(status && { status: status === "PLANNED" ? "OPEN" : status }),
  };
  return prisma.$transaction(async (tx) => {
    const total = await tx.task.count({ where });
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(filters.page, pages);
    const tasks = await tx.task.findMany({
      where,
      orderBy: view === "archive" ? [{ archivedAt: "desc" }, { id: "desc" }] : newest,
      include: taskInclude,
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    return { tasks, page, pages, total };
  });
}

export type TaskPage = Awaited<ReturnType<typeof getTaskPage>>;
export type TaskDetailData = NonNullable<Awaited<ReturnType<typeof getTaskDetail>>>;
