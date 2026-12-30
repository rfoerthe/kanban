import "server-only";
import { prisma } from "@/lib/db/client";
import { manager } from "@/features/boards/management";
import { eligibleAssignees } from "@/features/boards/access";
export async function rulesFor(boardId: string) {
  await manager(boardId);
  const board = await prisma.board.findUniqueOrThrow({
    where: { id: boardId },
    select: {
      id: true,
      visibility: true,
      archiveDays: true,
      columns: { select: { id: true, title: true }, orderBy: { position: "asc" } },
      rules: { orderBy: { id: "asc" } },
    },
  });
  const users = await prisma.user.findMany({
    where: board.visibility === "RESTRICTED" ? eligibleAssignees(board.id) : {},
    select: { id: true, username: true },
    orderBy: { username: "asc" },
  });
  return { ...board, users };
}
export type RuleSet = Awaited<ReturnType<typeof rulesFor>>;
