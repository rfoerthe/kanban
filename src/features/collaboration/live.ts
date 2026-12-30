import "server-only";
import { prisma } from "@/lib/db/client";
import { digest } from "@/features/auth/session";
import { visibleBoards, visibleTasks } from "@/features/boards/access";
import type { SafeUser } from "@/lib/types";

export async function revision(user: SafeUser, ids?: string[]) {
  const boards =
    ids ??
    (await prisma.board.findMany({ where: visibleBoards(user), select: { id: true } })).map(
      (b) => b.id
    );
  const scopes = ["team", "u:" + user.id, ...boards.map((id) => "b:" + id)];
  if (user.role === "ADMIN") scopes.push("admins");
  const changes = await prisma.pulse.findMany({
    where: { scope: { in: scopes } },
    orderBy: { scope: "asc" },
  });
  return digest(JSON.stringify([user.id, user.role, scopes.sort(), changes]));
}

export function unreadCount(user: SafeUser) {
  return prisma.notice.count({
    where: { userId: user.id, readAt: null, task: { ...visibleTasks(user), trashedAt: null } },
  });
}
