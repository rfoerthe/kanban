import "server-only";
import { requireAuth } from "@/features/auth/session";
import { visibleTasks } from "@/features/boards/access";
import { prisma } from "@/lib/db/client";
import { ticketFields } from "@/features/tasks/projection";
import { day } from "@/features/reports/metrics";

export async function getPlan(month: string, boardId?: string) {
  const user = await requireAuth();
  const start = new Date(month + "-01T00:00:00Z");
  const next = new Date(start);
  next.setUTCMonth(start.getUTCMonth() + 1);
  const first = new Date(+start - ((start.getUTCDay() + 6) % 7) * day);
  const end = new Date(+first + 42 * day);
  const window = { gte: first, lt: end };
  const tasks = await prisma.task.findMany({
    where: {
      ...visibleTasks(user),
      archivedAt: null,
      ...(boardId ? { column: { boardId } } : {}),
      AND: [
        {
          OR: [
            { dueDate: window },
            { plannedAt: window },
            { repeatAt: window },
            { plannedAt: { lt: first }, dueDate: { gte: end } },
          ],
        },
      ],
    },
    select: {
      id: true,
      title: true,
      ticket: ticketFields,
      plannedAt: true,
      dueDate: true,
      repeatAt: true,
      status: true,
      priority: true,
      column: { select: { board: { select: { title: true } } } },
      links: {
        where: { kind: "DEPENDS", target: visibleTasks(user) },
        select: {
          target: { select: { id: true, title: true, status: true, ticket: ticketFields } },
        },
      },
    },
    orderBy: [{ dueDate: "asc" }, { plannedAt: "asc" }, { id: "asc" }],
  });
  return { tasks, month, boardId, first, start, next };
}
export type Plan = Awaited<ReturnType<typeof getPlan>>;
