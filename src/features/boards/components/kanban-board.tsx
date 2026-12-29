"use client";

import { useMemo, useState, useCallback } from "react";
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
import { TaskCard } from "@/features/tasks/components/task-card";
import { previewTaskMove } from "@/features/boards/preview";
import { useBoardStore } from "@/features/boards/store";
import type { BoardWithColumns, TaskWithRelations } from "@/lib/types";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";

interface KanbanBoardProps {
  board: BoardWithColumns;
}

export function KanbanBoard({ board: persisted }: KanbanBoardProps) {
  const { persistTaskMove, persistColumnReorder } = useBoardStore();
  const [activeTask, setActiveTask] = useState<TaskWithRelations | null>(null);
  const [activeColumnId, setActiveColumnId] = useState<string | null>(null);
  // Hover is a local draft. Escape and a drop outside discard it without
  // writing to the store or restoring an obsolete server snapshot.
  const [draft, setDraft] = useState<BoardWithColumns | null>(null);
  const board = draft ?? persisted;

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
    const droppableContainers = args.droppableContainers.filter((item) =>
      !draggingColumn || item.data.current?.type === "column"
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
    if (active.data.current?.type === "column") setActiveColumnId(String(active.id));
  }

  function handleDragOver({ active, over }: DragOverEvent) {
    if (!over || active.data.current?.type !== "task") return;
    const id = String(active.id);
    setDraft((current) => {
      const base = current ?? persisted;
      const column = base.columns.find((c) => c.id === over.id || c.tasks.some((t) => t.id === over.id));
      if (!column || column.tasks.some((task) => task.id === id)) return current;
      const index = column.id === over.id ? column.tasks.length : column.tasks.findIndex((t) => t.id === over.id);
      return previewTaskMove(base, id, column.id, index);
    });
  }

  function resetDrag() {
    setDraft(null);
    setActiveTask(null);
    setActiveColumnId(null);
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    resetDrag();
    if (!over) return;
    if (active.data.current?.type === "column") {
      const target = columnIds.indexOf(String(over.id));
      if (target >= 0 && active.id !== over.id) void persistColumnReorder(String(active.id), target);
      return;
    }
    if (!activeTask) return;
    const column = board.columns.find((c) => c.id === over.id || c.tasks.some((t) => t.id === over.id));
    if (!column) return;
    const position = over.id === column.id
      ? column.tasks.filter((t) => t.id !== activeTask.id).length
      : column.tasks.findIndex((t) => t.id === over.id);
    if (position >= 0 && (column.id !== activeTask.columnId || position !== activeTask.position)) {
      void persistTaskMove(activeTask.id, column.id, position, activeTask.version);
    }
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={resetDrag}
    >
      <ScrollArea className="h-full w-full overflow-x-auto touch-pan-x" style={{ WebkitOverflowScrolling: 'touch' }}>
        <div className="flex h-full gap-3 p-4 pb-8 sm:gap-4 sm:p-6">
          <SortableContext
            items={columnIds}
            strategy={horizontalListSortingStrategy}
          >
            {board.columns.map((column) => (
              <KanbanColumn
                key={column.id}
                column={column}
                isOverlay={activeColumnId === column.id}
              />
            ))}
          </SortableContext>
        </div>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>

      {typeof window !== "undefined" &&
        createPortal(
          <DragOverlay dropAnimation={{ duration: 200, easing: 'ease-out' }}>
            {activeTask && <TaskCard task={activeTask} isOverlay />}
          </DragOverlay>,
          document.body
        )}
    </DndContext>
  );
}
