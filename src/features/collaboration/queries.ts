import "server-only";
import { requireAuth } from "@/features/auth/session";
import { prisma } from "@/lib/db/client";
import { visibleTasks, visibleBoards } from "@/features/boards/access";
import { ticketFields } from "@/features/tasks/projection";

const summary = {
  id: true,
  title: true,
  ticket: ticketFields,
  dueDate: true,
  blockedAt: true,
  blockReason: true,
  status: true,
  column: { select: { title: true, board: { select: { title: true } } } },
} as const;
const order = [{ createdAt: "desc" as const }, { id: "desc" as const }];

export async function overview() {
  const user = await requireAuth();
  const visible = visibleTasks(user);
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const where = {
    archivedAt: null,
    status: "OPEN" as const,
    AND: [
      visible,
      {
        OR: [{ assigneeId: user.id }, { people: { some: { userId: user.id, kind: "ASSIGNEE" } } }],
      },
    ],
  };
  const [total, due, late, blocked, mine, activity] = await prisma.$transaction([
    prisma.task.count({ where }),
    prisma.task.count({ where: { ...where, dueDate: today } }),
    prisma.task.count({ where: { ...where, dueDate: { lt: today } } }),
    prisma.task.count({ where: { ...where, blockedAt: { not: null } } }),
    prisma.task.findMany({
      where,
      select: summary,
      orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }, { id: "asc" }],
      take: 15,
    }),
    prisma.taskHistory.findMany({
      where: { task: { ...visible, trashedAt: null } },
      select: {
        id: true,
        actorName: true,
        createdAt: true,
        eventType: true,
        task: { select: summary },
      },
      orderBy: order,
      take: 25,
    }),
  ]);
  return { total, due, late, blocked, mine, activity };
}

export async function inbox() {
  const user = await requireAuth();
  const visible = visibleTasks(user);
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const [messages, reminders] = await prisma.$transaction([
    prisma.notice.findMany({
      where: { userId: user.id, task: { ...visible, trashedAt: null } },
      include: { task: { select: summary } },
      orderBy: [{ readAt: "asc" }, ...order],
      take: 100,
    }),
    prisma.task.findMany({
      where: {
        archivedAt: null,
        status: "OPEN",
        dueDate: { lte: new Date(today.getTime() + 2 * 86400000) },
        AND: [
          visible,
          { OR: [{ assigneeId: user.id }, { people: { some: { userId: user.id } } }] },
        ],
      },
      select: summary,
      orderBy: { dueDate: "asc" },
      take: 100,
    }),
  ]);
  return { messages, reminders };
}

export async function searchWorkspace(q: string) {
  const user = await requireAuth();
  const visible = visibleTasks(user);
  const number = /^KAN-\d{1,9}$/i.test(q) ? Number(q.slice(4)) : null;
  const [boards, tasks, comments, labels] = await prisma.$transaction([
    prisma.board.findMany({
      where: { ...visibleBoards(user), title: { contains: q } },
      select: { id: true, title: true },
      take: 30,
    }),
    prisma.task.findMany({
      where: {
        AND: [visible],
        trashedAt: null,
        OR: [
          { title: { contains: q } },
          { description: { contains: q } },
          { project: { contains: q } },
          ...(number ? [{ ticket: { number } }] : []),
        ],
      },
      select: summary,
      orderBy: order,
      take: 60,
    }),
    prisma.taskComment.findMany({
      where: { body: { contains: q }, task: { ...visible, trashedAt: null } },
      select: { id: true, body: true, authorName: true, task: { select: summary } },
      orderBy: order,
      take: 30,
    }),
    prisma.label.findMany({
      where: { name: { contains: q }, tasks: { some: { task: { ...visible, trashedAt: null } } } },
      select: { id: true, name: true },
      take: 30,
    }),
  ]);
  return { boards, tasks, comments, labels };
}
export type Summary = Awaited<ReturnType<typeof overview>>["mine"][number];
