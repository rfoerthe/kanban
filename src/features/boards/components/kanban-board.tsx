"use client";

import { useId, useMemo, useState, useCallback, useOptimistic } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  pointerWithin,
  closestCorners,
  type CollisionDetection,
  type DragStartEvent,
  type DragOverEvent,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { createPortal } from "react-dom";
import { KanbanColumn } from "@/features/boards/components/kanban-column";
import { CardPreview } from "@/features/tasks/components/task-card";
import { previewColumnMove, previewTaskMove } from "@/features/boards/preview";
import { ErrorMessage } from "@/components/feedback";
import { useMutation } from "@/components/use-mutation";
import { moveTask } from "@/features/tasks/actions";
import { reorderColumns } from "../actions";
import type { BoardWithColumns, TaskWithRelations } from "@/lib/types";

interface KanbanBoardProps {
  board: BoardWithColumns;
}

export function KanbanBoard({ board: persisted }: KanbanBoardProps) {
  const dragId = useId();
  const { run, pending, error } = useMutation(
    "Unable to move this item. Check for changes and try again."
  );
  const [optimistic, showMove] = useOptimistic(
    persisted,
    (base, move: { id: string; position: number; columnId?: string }) =>
      move.columnId
        ? previewTaskMove(base, move.id, move.columnId, move.position)
        : previewColumnMove(base, move.id, move.position)
  );
  const [activeTask, setActiveTask] = useState<TaskWithRelations | null>(null);
  // Hover is a local draft. Escape and a drop outside discard it without
  // writing to the store or restoring an obsolete server snapshot.
  const [draft, setDraft] = useState<BoardWithColumns | null>(null);
  const board = draft ?? optimistic;

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const collisionDetection: CollisionDetection = useCallback((args) => {
    const draggingColumn = args.active.data.current?.type === "column";
    const droppableContainers = args.droppableContainers.filter(
      (item) => !draggingColumn || item.data.current?.type === "column"
    );
    const options = { ...args, droppableContainers };
    if (!args.pointerCoordinates) return closestCorners(options);
    const hits = pointerWithin(options);
    const task = hits.find((hit) => hit.data?.droppableContainer?.data?.current?.type === "task");
    return task ? [task] : hits;
  }, []);

  const columnIds = useMemo(() => board.columns.map((c) => c.id), [board.columns]);

  function handleDragStart({ active }: DragStartEvent) {
    if (active.data.current?.type === "task") setActiveTask(active.data.current.task);
  }

  function handleDragOver({ active, over }: DragOverEvent) {
    if (!over || active.data.current?.type !== "task") return;
    const id = String(active.id);
    setDraft((current) => {
      const base = current ?? optimistic;
      const column = base.columns.find(
        (c) => c.id === over.id || c.tasks.some((t) => t.id === over.id)
      );
      if (!column || column.tasks.some((task) => task.id === id)) return current;
      const index =
        column.id === over.id
          ? column.tasks.length
          : column.tasks.findIndex((t) => t.id === over.id);
      return previewTaskMove(base, id, column.id, index);
    });
  }

  function resetDrag() {
    setDraft(null);
    setActiveTask(null);
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    resetDrag();
    if (!over) return;
    if (active.data.current?.type === "column") {
      const target = columnIds.indexOf(String(over.id));
      if (target >= 0 && active.id !== over.id) {
        run(async () => {
          showMove({ id: String(active.id), position: target });
          await reorderColumns(String(active.id), target);
        });
      }
      return;
    }
    if (!activeTask) return;
    const column = board.columns.find(
      (c) => c.id === over.id || c.tasks.some((t) => t.id === over.id)
    );
    if (!column) return;
    const position =
      over.id === column.id
        ? column.tasks.filter((t) => t.id !== activeTask.id).length
        : column.tasks.findIndex((t) => t.id === over.id);
    if (position >= 0 && (column.id !== activeTask.columnId || position !== activeTask.position)) {
      run(async () => {
        showMove({ id: activeTask.id, columnId: column.id, position });
        await moveTask(activeTask.id, column.id, position, activeTask.version);
      });
    }
  }

  return (
    <DndContext
      id={dragId}
      sensors={sensors}
      collisionDetection={collisionDetection}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={resetDrag}
    >
      <div className="flex h-full flex-col">
        <ErrorMessage>{error}</ErrorMessage>
        <div className="min-h-0 flex-1 overflow-x-auto">
          <div className="flex h-full gap-3 p-4 pb-8 sm:gap-4 sm:p-6">
            <SortableContext items={columnIds} strategy={horizontalListSortingStrategy}>
              {board.columns.map((column) => (
                <KanbanColumn key={column.id} column={column} pending={pending} />
              ))}
            </SortableContext>
          </div>
        </div>
      </div>

      {typeof window !== "undefined" &&
        createPortal(
          <DragOverlay dropAnimation={{ duration: 200, easing: "ease-out" }}>
            {activeTask && <CardPreview task={activeTask} />}
          </DragOverlay>,
          document.body
        )}
    </DndContext>
  );
}
