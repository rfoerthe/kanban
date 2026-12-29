"use client";

import { useEffect, useState } from "react";
import { useBoardStore } from "@/features/boards/store";
import { Sidebar } from "@/features/boards/components/sidebar";
import type { ActiveView } from "@/features/boards/components/sidebar";
import { BoardHeader } from "@/features/boards/components/board-header";
import { KanbanBoard } from "@/features/boards/components/kanban-board";
import { EmptyState } from "@/features/boards/components/empty-state";
import { TasksView } from "@/features/tasks/components/tasks-view";
import { AuthGuard } from "@/features/auth/components/auth-guard";
import type { BoardWithColumns } from "@/lib/types";

export function BoardShell({
  initialBoards,
}: {
  initialBoards: BoardWithColumns[];
}) {
  const {
    boards,
    activeBoardId,
    setBoards,
    setActiveBoardId,
    getActiveBoard,
  } = useBoardStore();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeView, setActiveView] = useState<ActiveView>("boards");

  useEffect(() => {
    setBoards(initialBoards);
    if (initialBoards.length > 0 && !useBoardStore.getState().activeBoardId) {
      setActiveBoardId(initialBoards[0].id);
    }
  }, [initialBoards, setBoards, setActiveBoardId]);

  const activeBoard = getActiveBoard();

  const handleSelectBoard = (id: string) => {
    setActiveBoardId(id);
    setActiveView("boards");
  };

  return (
    <AuthGuard>
      <div className="flex h-screen overflow-hidden bg-muted/30">
        <Sidebar
          boards={boards}
          activeBoardId={activeView === "boards" ? activeBoardId : null}
          onSelectBoard={handleSelectBoard}
          isOpen={sidebarOpen}
          onToggle={() => setSidebarOpen(!sidebarOpen)}
          activeView={activeView}
          onChangeView={setActiveView}
        />

        <div className="flex flex-1 flex-col overflow-hidden min-w-0">
          {activeView === "boards" ? (
            <>
              <BoardHeader
                board={activeBoard}
                sidebarOpen={sidebarOpen}
                onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
              />
              <main className="flex-1 overflow-hidden min-w-0">
                {activeBoard ? (
                  <KanbanBoard key={activeBoard.id} board={activeBoard} />
                ) : (
                  <EmptyState />
                )}
              </main>
            </>
          ) : (
            <TasksView
              sidebarOpen={sidebarOpen}
              onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
            />
          )}
        </div>
      </div>
    </AuthGuard>
  );
}
