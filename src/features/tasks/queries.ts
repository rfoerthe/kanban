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

const relatedFields = {
  id: true,
  title: true,
  status: true,
  archivedAt: true,
  ticket: { select: { number: true } },
} as const;

export async function getTaskDetail(id: string) {
  const user = await requireAuth();
  if (!idSchema.safeParse(id).success) return null;
  return prisma.task.findFirst({
    where: { id, ...visibleTasks(user) },
    include: {
      ...taskInclude,
      history: { orderBy: newest },
      attachments: { select: { id: true, name: true, type: true, size: true }, orderBy: newest },
      workLogs: { include: { user: { select: { username: true } } }, orderBy: newest },
      links: {
        where: { target: visibleTasks(user) },
        include: { target: { select: relatedFields } },
      },
      inbound: {
        where: { task: visibleTasks(user) },
        include: { task: { select: relatedFields } },
      },
      people: {
        where: { OR: [{ kind: "ASSIGNEE" }, { userId: user.id }] },
        select: {
          kind: true,
          user: { select: { id: true, username: true, firstName: true, lastName: true } },
        },
      },
      stages: { orderBy: [{ enteredAt: "desc" }, { id: "desc" }] },
      blocks: { orderBy: { start: "desc" } },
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
  const { q, status, board, assignee, priority, view, label, sort } = filters;
  const criteria: Prisma.TaskWhereInput[] = [visibleTasks(user)];
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  if (view === "backlog") criteria.push({ columnId: null, status: "OPEN" });
  if (view === "templates") criteria.push({ template: true });
  if (assignee === "me")
    criteria.push({
      OR: [{ assigneeId: user.id }, { people: { some: { kind: "ASSIGNEE", userId: user.id } } }],
    });
  if (assignee === "none")
    criteria.push({ assigneeId: null, people: { none: { kind: "ASSIGNEE" } } });
  if (status === "PLANNED") criteria.push({ columnId: { not: null }, status: "OPEN" });
  else if (status === "READY") criteria.push({ column: { category: "TODO" }, status: "OPEN" });
  else if (status === "IN_PROGRESS")
    criteria.push({
      status: "OPEN",
      OR: [{ column: { category: "IN_PROGRESS" } }, { columnId: null, startedAt: { not: null } }],
    });
  else if (status === "BLOCKED") criteria.push({ blockedAt: { not: null } });
  else if (status === "LATE") criteria.push({ status: "OPEN", dueDate: { lt: today } });
  else if (status === "TODAY") criteria.push({ status: "OPEN", dueDate: today });
  else if (status) criteria.push({ status });
  const ticket = /^KAN-\d{1,9}$/i.test(q) ? Number(q.slice(4)) : null;
  const ordering: Prisma.TaskOrderByWithRelationInput[] =
    view === "backlog"
      ? [{ adminOnly: "asc" }, { backlogRank: "asc" }, { createdAt: "asc" }, { id: "asc" }]
      : sort === "title"
        ? [{ title: "asc" }, { id: "asc" }]
        : sort === "oldest"
          ? [{ createdAt: "asc" }, { id: "asc" }]
          : sort === "due"
            ? [{ dueDate: { sort: "asc", nulls: "last" } }, { id: "asc" }]
            : sort === "priority"
              ? [{ priority: "asc" }, { id: "asc" }]
              : sort === "assignee"
                ? [{ assignee: { username: "asc" } }, { id: "asc" }]
                : sort === "updated"
                  ? [{ updatedAt: "desc" }, { id: "asc" }]
                  : view === "archive" || view === "trash"
                    ? [{ archivedAt: "desc" }, { id: "desc" }]
                    : newest;
  const where: Prisma.TaskWhereInput = {
    AND: criteria,
    archivedAt: view === "archive" || view === "trash" ? { not: null } : null,
    trashedAt: view === "trash" ? { not: null } : null,
    priority,
    ...(label && { labels: { some: { labelId: label } } }),
    ...(q && {
      OR: [
        { title: { contains: q } },
        { description: { contains: q } },
        { comments: { some: { body: { contains: q } } } },
        { labels: { some: { label: { name: { contains: q } } } } },
        { project: { contains: q } },
        { column: { board: { title: { contains: q } } } },
        ...(ticket ? [{ ticket: { number: ticket } }] : []),
      ],
    }),
    ...(board && (board === "none" ? { columnId: null } : { column: { boardId: board } })),
  };
  return prisma.$transaction(async (tx) => {
    const total = await tx.task.count({ where });
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(filters.page, pages);
    let skip = (page - 1) * pageSize;
    const tasks: import("@/lib/types").BacklogTask[] = [];
    const sorted = sort === "priority" && view !== "backlog" && !priority;
    for (const level of sorted ? (["HIGH", "MEDIUM", "LOW"] as const) : [priority]) {
      const filter = { ...where, priority: level };
      if (sorted && skip) {
        const size = await tx.task.count({ where: filter });
        if (size <= skip) {
          skip -= size;
          continue;
        }
      }
      tasks.push(
        ...(await tx.task.findMany({
          where: filter,
          orderBy: ordering,
          include: taskInclude,
          skip,
          take: pageSize - tasks.length,
        }))
      );
      if (tasks.length >= pageSize) break;
      skip = 0;
    }
    return { tasks, page, pages, total };
  });
}

export type TaskPage = Awaited<ReturnType<typeof getTaskPage>>;
export type TaskDetailData = NonNullable<Awaited<ReturnType<typeof getTaskDetail>>>;
