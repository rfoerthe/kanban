import { prisma } from "@/lib/db/client";
import { pageUser } from "@/features/auth/pages";
import { BoardList } from "@/features/boards/components/board-list";

export default async function BoardsPage() {
  const actor = await pageUser("/boards");
  const templates =
    actor.role === "ADMIN"
      ? await prisma.boardTemplate.findMany({
          select: { id: true, title: true },
          orderBy: { title: "asc" },
        })
      : [];
  return <BoardList templates={templates} />;
}
