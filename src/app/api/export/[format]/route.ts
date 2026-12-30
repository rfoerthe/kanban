import { getSession } from "@/features/auth/session";
import { report, rangeSchema } from "@/features/reports/queries";
import { reportRows, csv, workbook, calendar } from "@/features/reports/export";
import { visibleTasks } from "@/features/boards/access";
import { prisma } from "@/lib/db/client";

export async function GET(request: Request, context: RouteContext<"/api/export/[format]">) {
  const user = await getSession();
  if (!user) return new Response(null, { status: 401 });
  const { format } = await context.params;
  const url = new URL(request.url);
  const query = rangeSchema.safeParse({
    board: url.searchParams.get("board") || undefined,
    days: url.searchParams.get("days"),
  });
  if (!query.success || !["ics", "csv", "xlsx"].includes(format))
    return new Response(null, { status: 400 });
  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "Content-Disposition": 'attachment; filename="kanban.' + format + '"',
    "X-Content-Type-Options": "nosniff",
  });
  if (format === "ics") {
    const tasks = await prisma.task.findMany({
      where: {
        ...visibleTasks(user),
        archivedAt: null,
        status: "OPEN",
        dueDate: { not: null },
        ...(query.data.board && { column: { boardId: query.data.board } }),
      },
      select: { id: true, title: true, dueDate: true, updatedAt: true },
    });
    headers.set("Content-Type", "text/calendar; charset=utf-8");
    return new Response(calendar(tasks), { headers });
  }
  const data = await report(user, query.data);
  if (!data) return new Response(null, { status: 404 });
  const rows = reportRows(data.metrics);
  headers.set(
    "Content-Type",
    format === "csv"
      ? "text/csv; charset=utf-8"
      : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
  return new Response(format === "csv" ? csv(rows) : await workbook(rows), { headers });
}
