import { prisma } from "@/lib/db/client";
import { digest, userFields } from "@/features/auth/session";
import { visibleTasks } from "@/features/boards/access";
import { calendar } from "@/features/reports/export";

export async function GET(_request: Request, context: RouteContext<"/api/calendar/[feed]">) {
  const { feed } = await context.params;
  const match = /^(cal_[a-f0-9]{64})\.ics$/.exec(feed);
  if (!match) return new Response(null, { status: 404 });
  const binding = await prisma.apiToken.findUnique({
    where: {
      tokenHash: digest(match[1]),
      calendarOnly: true,
      writable: false,
      expiresAt: { gt: new Date() },
    },
    select: { user: { select: userFields } },
  });
  if (!binding) return new Response(null, { status: 404 });
  const { user } = binding;
  const tasks = await prisma.task.findMany({
    where: {
      archivedAt: null,
      status: "OPEN",
      dueDate: { not: null },
      AND: [
        visibleTasks(user),
        {
          OR: [
            { assigneeId: user.id },
            { people: { some: { userId: user.id, kind: "ASSIGNEE" } } },
          ],
        },
      ],
    },
    select: { id: true, title: true, dueDate: true, updatedAt: true },
  });
  return new Response(calendar(tasks), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
}
