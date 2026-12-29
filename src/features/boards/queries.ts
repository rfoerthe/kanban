import "server-only";
import { cache } from "react";
import { prisma } from "@/lib/db/client";
import { requireAuth } from "@/features/auth/session";
import { idSchema } from "@/lib/validation";
import { visibleBoards } from "./access";
import { columns } from "./projection";

export async function getBoard(boardId: string) {
  const user = await requireAuth();
  if (!idSchema.safeParse(boardId).success) return null;
  return prisma.board.findFirst({
    where: { id: boardId, ...visibleBoards(user) },
    include: { columns },
  });
}

export const getBoardSummaries = cache(async () => {
  const user = await requireAuth();
  const boards = await prisma.board.findMany({
    where: visibleBoards(user),
    select: {
      id: true,
      title: true,
      visibility: true,
      _count: { select: { columns: true } },
      members: { where: { userId: user.id }, select: { role: true } },
    },
    orderBy: [{ title: "asc" }, { id: "asc" }],
  });
  return boards.map(({ members, ...board }) => ({
    ...board,
    canEdit: user.role === "ADMIN" || (user.role === "USER" && members[0]?.role !== "VIEWER"),
  }));
});
