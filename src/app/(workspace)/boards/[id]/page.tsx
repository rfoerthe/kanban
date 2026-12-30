import { notFound } from "next/navigation";
import { pageUser } from "@/features/auth/pages";
import { getBoard, getViews } from "@/features/boards/queries";
import { BoardHeader } from "@/features/boards/components/board-header";
import { KanbanBoard } from "@/features/boards/components/kanban-board";
import { getTaskDetail, getVisibleLabels } from "@/features/tasks/queries";
import { labelScope } from "@/features/tasks/labels";
import { TaskDetail } from "@/features/tasks/components/task-detail";
import { TaskPane } from "@/features/tasks/components/task-pane";

export default async function BoardPage({ params, searchParams }: PageProps<"/boards/[id]">) {
  const { id } = await params;
  await pageUser("/boards/" + id);
  const { card } = await searchParams;
  const [board, views, task, labels] = await Promise.all([
    getBoard(id),
    getViews(id),
    typeof card === "string" ? getTaskDetail(card) : null,
    card ? getVisibleLabels() : [],
  ]);
  if (!board) notFound();
  return (
    <>
      <BoardHeader board={board} />
      <section aria-label="Board columns" className="min-h-0 flex-1 overflow-hidden bg-muted/40">
        <KanbanBoard key={id} board={board} views={views} />
      </section>
      {task?.column?.board.id === id && (
        <TaskPane boardId={id}>
          <TaskDetail
            key={task.id}
            task={task}
            panel
            labels={labels.filter((l) => l.scope === labelScope(board))}
          />
        </TaskPane>
      )}
    </>
  );
}
