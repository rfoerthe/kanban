"use client";
import { useTranslator } from "@/features/i18n/locale";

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
import { groupsSchema } from "../schemas";
import { BoardToolbar } from "./board-toolbar";
import { useWorkspace } from "@/components/workspace";
import { defaultView, lanes, matches } from "../views";
import type { SavedViews } from "../queries";
import { TaskCard } from "@/features/tasks/components/task-card";
import { KanbanColumn } from "@/features/boards/components/kanban-column";
import { CardPreview } from "@/features/tasks/components/task-card";
import { previewColumnMove, previewTaskMove } from "@/features/boards/preview";
import { ErrorMessage } from "@/components/feedback";
import { useMutation } from "@/components/use-mutation";
import { tryMove } from "@/features/tasks/actions";
import { reorderColumns } from "../actions";
import type { BoardWithColumns, TaskWithRelations } from "@/lib/types";

interface KanbanBoardProps {
  board: BoardWithColumns;
  views: SavedViews;
}

export function KanbanBoard({ board: persisted, views }: KanbanBoardProps) {
  const tr = useTranslator();

  const dragId = useId();
  const { user, now } = useWorkspace();
  const [view, setView] = useState(defaultView);
  const { run, pending, error, setError } = useMutation(
    tr("Unable to move this item. Check for changes and try again.")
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

  const filtered = !!(view.q || view.due || view.assignee || view.label || view.priority);
  const all = board.columns.flatMap((c) => c.tasks);
  const shown = all.filter((t) =>
    matches(t, view, user.id, new Date(now).toISOString().slice(0, 10))
  );
  const visible = filtered ? new Set(shown.map((t) => t.id)) : undefined;
  const groups = new Map<string, Set<string>>();
  if (view.lane)
    for (const task of shown) {
      const keys = lanes(task, view.lane);
      for (const key of keys.length ? keys : ["—"]) {
        const ids = groups.get(key) ?? new Set<string>();
        ids.add(task.id);
        groups.set(key, ids);
      }
    }

  const fullWip =
    board.hardLimit &&
    board.wipLimit !== null &&
    board.columns.reduce(
      (sum, c) => sum + (c.category === "IN_PROGRESS" ? c.tasks.length : 0),
      0
    ) >= board.wipLimit;
  const fullGroups = groupsSchema
    .parse(board.wipGroups ?? [])
    .filter(
      (g) =>
        g.hard &&
        board.columns.reduce(
          (sum, c) => sum + (g.columns.includes(c.id) ? c.tasks.length : 0),
          0
        ) >= g.limit
    );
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
    if (column.id !== activeTask.columnId) {
      for (const group of groupsSchema.parse(board.wipGroups ?? [])) {
        if (
          group.hard &&
          group.columns.includes(column.id) &&
          !group.columns.includes(activeTask.columnId ?? "") &&
          board.columns.reduce(
            (n, c) => n + (group.columns.includes(c.id) ? c.tasks.length : 0),
            0
          ) > group.limit
        ) {
          setError(tr("The group WIP limit has been reached."));
          return;
        }
      }
      const destination = persisted.columns.find((c) => c.id === column.id)!;
      if (
        destination.hardLimit &&
        destination.wipLimit &&
        destination.tasks.length >= destination.wipLimit
      ) {
        setError(tr("The column WIP limit has been reached."));
        return;
      }
      if (
        Array.isArray(destination.allowedFrom) &&
        destination.allowedFrom.length &&
        !destination.allowedFrom.includes(activeTask.columnId)
      ) {
        setError(tr("This transition is not allowed."));
        return;
      }
      const count = board.columns
        .filter((c) => c.category === "IN_PROGRESS")
        .reduce((n, c) => n + c.tasks.length, 0);
      if (
        board.hardLimit &&
        board.wipLimit &&
        destination.category === "IN_PROGRESS" &&
        persisted.columns.find((c) => c.id === activeTask.columnId)?.category !== "IN_PROGRESS" &&
        count > board.wipLimit
      ) {
        setError(tr("The board WIP limit has been reached."));
        return;
      }
      if (
        destination.requireReady &&
        (activeTask.blockedAt || activeTask.checklist.some((item) => !item.done))
      ) {
        setError(tr("Resolve blocks and complete the checklist first."));
        return;
      }
    }
    if (position >= 0 && (column.id !== activeTask.columnId || position !== activeTask.position)) {
      run(async () => {
        showMove({ id: activeTask.id, columnId: column.id, position });
        const result = await tryMove(activeTask.id, activeTask.version, {
          columnId: column.id,
          position,
        });
        if (!result.ok) setError(tr(result.message));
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
        <BoardToolbar
          board={persisted}
          view={view}
          setView={setView}
          filtered={filtered}
          views={views}
        />
        <ErrorMessage>{error}</ErrorMessage>
        {view.lane ? (
          <div className="min-h-0 flex-1 space-y-5 overflow-auto p-4">
            {!groups.size && <p className="hint">{tr("No matches")}</p>}
            {[...groups].map(([key, ids]) => (
              <section key={key} className="w-max min-w-full">
                <h2 className="sticky left-0 mb-2 w-fit text-sm font-semibold">
                  {view.lane === "priority" ? tr(key) : key} · {ids.size}
                </h2>
                <div className="flex items-stretch gap-3">
                  {board.columns.map((c) => (
                    <div key={c.id} className="w-72 space-y-2 rounded-xl border bg-muted/60 p-2">
                      <h3 className="truncate px-1 text-xs font-medium text-muted-foreground">
                        {c.title}
                      </h3>
                      {c.tasks
                        .filter((t) => ids.has(t.id))
                        .map((task) => (
                          <TaskCard
                            key={task.id}
                            task={task}
                            boardId={board.id}
                            pending={pending}
                            locked
                            compact={view.compact}
                            sleDays={board.sleDays}
                          />
                        ))}
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-x-auto">
            <div className="flex h-full gap-3 p-4 pb-8 sm:gap-4 sm:p-6">
              <SortableContext items={columnIds} strategy={horizontalListSortingStrategy}>
                {board.columns.map((column) => (
                  <KanbanColumn
                    capacityBlocked={
                      (fullWip && column.category === "IN_PROGRESS") ||
                      fullGroups.some((g) => g.columns.includes(column.id))
                    }
                    visible={visible}
                    compact={view.compact}
                    columns={board.columns}
                    sleDays={board.sleDays}
                    key={column.id}
                    column={column}
                    pending={pending}
                  />
                ))}
              </SortableContext>
            </div>
          </div>
        )}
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
