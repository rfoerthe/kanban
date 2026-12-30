import "server-only";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { visibleTasks, visibleBoards } from "@/features/boards/access";
import { idSchema } from "@/lib/validation";
import type { SafeUser } from "@/lib/types";
import { calculate, day, isoDay } from "./metrics";

export const rangeSchema = z.object({
  board: idSchema.optional(),
  days: z.enum(["7", "14", "30", "90", "180"]).catch("30"),
});
export async function report(user: SafeUser, query: unknown, now = new Date()) {
  const { board, days } = rangeSchema.parse(query);
  const config = board
    ? await prisma.board.findFirst({
        where: { id: board, ...visibleBoards(user) },
        select: { id: true, sleDays: true, slePercent: true },
      })
    : null;
  if (board && !config) return null;
  const from = new Date(Date.parse(isoDay(now)) - (Number(days) - 1) * day);
  const tasks = await prisma.task.findMany({
    where: {
      ...visibleTasks(user),
      trashedAt: null,
      AND: [
        {
          OR: [
            { archivedAt: null },
            { archivedAt: { gte: from } },
            { stages: { some: { enteredAt: { gte: from } } } },
          ],
        },
        ...(board
          ? [{ OR: [{ column: { boardId: board } }, { stages: { some: { boardId: board } } }] }]
          : []),
      ],
    },
    select: {
      id: true,
      title: true,
      status: true,
      startedAt: true,
      createdAt: true,
      dueDate: true,
      archivedAt: true,
      ticket: { select: { number: true } },
      column: { select: { boardId: true, category: true } },
      assignee: { select: { username: true } },
      people: { where: { kind: "ASSIGNEE" }, select: { user: { select: { username: true } } } },
      stages: { where: { boardId: board, OR: [{ leftAt: null }, { leftAt: { gte: from } }] } },
      blocks: { where: { OR: [{ end: null }, { end: { gte: from } }] } },
      history: {
        where: { eventType: "DUE_DATE_CHANGED", createdAt: { gte: from } },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { oldValue: true, createdAt: true },
      },
    },
  });
  return {
    board: config,
    days: Number(days),
    metrics: calculate(tasks, Number(days), now, board, config?.slePercent),
  };
}
export type Report = NonNullable<Awaited<ReturnType<typeof report>>>;
