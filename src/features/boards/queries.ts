import "server-only";
import { cache } from "react";
import { prisma } from "@/lib/db/client";
import { requireAuth } from "@/features/auth/session";
import { idSchema } from "@/lib/validation";
import { columns } from "./projection";

export async function getBoard(boardId: string) {
  await requireAuth();
  if (!idSchema.safeParse(boardId).success) return null;
  return prisma.board.findUnique({ where: { id: boardId }, include: { columns } });
}

export const getBoardSummaries = cache(async () => {
  await requireAuth();
  return prisma.board.findMany({
    select: { id: true, title: true, _count: { select: { columns: true } } },
    orderBy: [{ title: "asc" }, { id: "asc" }],
  });
});
