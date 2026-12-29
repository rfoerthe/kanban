import { notFound } from "next/navigation";
import { pageUser } from "@/features/auth/pages";
import { getBoard } from "@/features/boards/queries";
import { BoardHeader } from "@/features/boards/components/board-header";
import { KanbanBoard } from "@/features/boards/components/kanban-board";

export default async function BoardPage({ params }: PageProps<"/boards/[id]">) {
  const { id } = await params;
  await pageUser("/boards/" + id);
  const board = await getBoard(id);
  if (!board) notFound();
  return (
    <>
      <BoardHeader board={board} />
      <section aria-label="Board columns" className="min-h-0 flex-1 overflow-hidden bg-muted/40">
        <KanbanBoard key={id} board={board} />
      </section>
    </>
  );
}
