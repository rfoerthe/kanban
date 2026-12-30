import "server-only";
import { prisma } from "@/lib/db/client";
import { day, isoDay } from "@/features/reports/metrics";
import type { SafeUser } from "@/lib/types";
import { copyInside } from "@/features/tasks/copy";
import { archiveInside } from "@/features/tasks/archive";
import { taskInclude } from "@/features/tasks/projection";
import { audit } from "@/features/boards/management";

// Internal actor only. No account, password or bearer token can sign in as this identity.
const system: SafeUser = {
  id: "",
  username: "Automation",
  firstName: "Kanban",
  lastName: "Automation",
  role: "ADMIN",
  createdAt: new Date(0),
};

export async function maintain(now = new Date()) {
  const result = { created: 0, archived: 0, reminded: 0, failed: 0 };
  const today = new Date(isoDay(now));
  const recurring = await prisma.task.findMany({
    where: { archivedAt: null, repeatAt: { lte: today }, repeatDays: { not: null } },
    select: { id: true, version: true },
    orderBy: { repeatAt: "asc" },
    take: 100,
  });
  for (const row of recurring) {
    try {
      const created = await prisma.$transaction(async (tx) => {
        const source = await tx.task.findFirst({
          where: { ...row, archivedAt: null, repeatAt: { lte: today } },
          include: taskInclude,
        });
        if (!source?.repeatAt || !source.repeatDays) return false;
        const interval = source.repeatDays * day;
        const next = new Date(
          +source.repeatAt +
            (Math.floor((+today - Number(source.repeatAt)) / interval) + 1) * interval
        );
        const column = source.column
          ? await tx.column.findFirstOrThrow({
              where: { boardId: source.column.board.id, category: "TODO" },
              orderBy: { position: "asc" },
            })
          : null;
        await copyInside(tx, system, source, source.title, source.repeatAt, column?.id ?? null);
        await tx.task.update({ where: row, data: { repeatAt: next, version: { increment: 1 } } });
        await audit(system, "RECURRENCE", source.id, tx);
        return true;
      });
      if (created) result.created++;
    } catch {
      result.failed++;
    }
  }
  const boards = await prisma.board.findMany({
    where: { archiveDays: { not: null } },
    select: { id: true, archiveDays: true },
  });
  for (const board of boards) {
    const done = await prisma.task.findMany({
      where: {
        column: { boardId: board.id },
        archivedAt: null,
        status: "DONE",
        repeatAt: null,
        template: false,
        completedAt: { lte: new Date(+now - board.archiveDays! * day) },
      },
      select: { id: true, version: true },
      take: 100,
    });
    for (const item of done) {
      try {
        await prisma.$transaction(async (tx) => {
          await tx.task.findFirstOrThrow({
            where: {
              ...item,
              column: { boardId: board.id, board: { archiveDays: board.archiveDays } },
            },
            select: { id: true },
          });
          await archiveInside(tx, system, item.id, item.version);
        });
        result.archived++;
      } catch {
        result.failed++;
      }
    }
  }
  const tasks = await prisma.task.findMany({
    where: { archivedAt: null, status: "OPEN", dueDate: { lte: new Date(+today + 2 * day) } },
    select: { id: true, assigneeId: true, dueDate: true, people: { select: { userId: true } } },
  });
  for (const t of tasks) {
    const ids = new Set(t.people.map((p) => p.userId));
    if (t.assigneeId) ids.add(t.assigneeId);
    const kind =
      Number(t.dueDate) < +today
        ? "OVERDUE"
        : Number(t.dueDate) === +today
          ? "DUE_TODAY"
          : "DUE_SOON";
    for (const userId of ids) {
      const key = JSON.stringify([t.id, userId, kind, isoDay(t.dueDate!)]);
      const count =
        await prisma.$executeRaw`INSERT OR IGNORE INTO Notice (id,userId,taskId,kind,actor,dedupe)
    VALUES (lower(hex(randomblob(16))),${userId},${t.id},${kind},'Automation',${key})`;
      result.reminded += count;
    }
  }
  return result;
}
