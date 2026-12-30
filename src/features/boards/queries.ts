import "server-only";
import { cache } from "react";
import { prisma } from "@/lib/db/client";
import { requireAuth } from "@/features/auth/session";
import { idSchema } from "@/lib/validation";
import { teamMembership, visibleBoards } from "./access";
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
      teams: { where: teamMembership(user.id), select: { role: true } },
      favorites: { where: { userId: user.id }, select: { userId: true } },
      members: { where: { userId: user.id }, select: { role: true } },
    },
    orderBy: [{ title: "asc" }, { id: "asc" }],
  });
  return boards.map(({ members, teams, favorites, ...board }) => ({
    ...board,
    favorite: favorites.length > 0,
    canManage: user.role === "ADMIN" || (user.role === "USER" && members[0]?.role === "MANAGER"),
    canEdit:
      user.role === "ADMIN" ||
      (user.role === "USER" &&
        (members.length
          ? members[0].role !== "VIEWER"
          : board.visibility === "TEAM" || teams.some((t) => t.role === "EDITOR"))),
  }));
});

export async function getViews(boardId: string) {
  const user = await requireAuth();
  return prisma.savedView.findMany({
    where: { boardId, board: visibleBoards(user), OR: [{ userId: user.id }, { shared: true }] },
    orderBy: { title: "asc" },
  });
}
export type SavedViews = Awaited<ReturnType<typeof getViews>>;
