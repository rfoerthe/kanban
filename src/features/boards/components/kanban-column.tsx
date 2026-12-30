"use client";
import { useTranslator } from "@/features/i18n/locale";

import { useState } from "react";
import { useSortable, SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { MoreHorizontal, Plus, Pencil, Trash2, GripVertical } from "lucide-react";
import { TaskCard } from "@/features/tasks/components/task-card";
import { TaskEditor } from "@/features/tasks/components/task-editor";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Confirm } from "@/components/confirm";
import { useWorkspace, useCanEdit } from "@/components/workspace";
import type { ColumnWithTasks } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ColumnEditor } from "./column-editor";
import { deleteColumn } from "../actions";

const dot = { TODO: "bg-slate-400", IN_PROGRESS: "bg-blue-500", DONE: "bg-emerald-500" };

export function KanbanColumn({
  column,
  columns,
  pending,
  visible,
  compact,
  sleDays,
  locked = false,
  capacityBlocked,
}: {
  column: ColumnWithTasks;
  columns: ColumnWithTasks[];
  pending: boolean;
  visible?: Set<string>;
  compact?: boolean;
  sleDays?: number | null;
  locked?: boolean;
  capacityBlocked?: boolean;
}) {
  const tr = useTranslator();

  const { boards } = useWorkspace();
  const admin = boards.find((b) => b.id === column.boardId)?.canManage;
  const full = !!column.wipLimit && column.tasks.length >= column.wipLimit;
  const restricted =
    column.requireReady || Boolean(Array.isArray(column.allowedFrom) && column.allowedFrom.length);
  const items = column.tasks.filter((t) => !visible || visible.has(t.id));
  const canEdit = useCanEdit(column.boardId);
  const [dialog, setDialog] = useState<"create" | "edit" | "delete" | null>(null);
  const close = () => setDialog(null);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging, isOver } =
    useSortable({
      id: column.id,
      data: { type: "column", column },
      disabled: { draggable: !admin || pending || locked, droppable: false },
    });

  return (
    <section
      ref={setNodeRef}
      aria-label={column.title}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "flex w-72 max-w-[85vw] shrink-0 flex-col rounded-xl border bg-muted/70",
        full && "border-amber-500/60",
        isDragging && "opacity-50",
        isOver && "ring-2 ring-ring/30"
      )}
    >
      <div className="flex items-center gap-2 p-3">
        {admin && (
          <button
            aria-label={tr("Move column") + " " + column.title}
            disabled={pending || locked}
            className="touch-none cursor-grab text-muted-foreground"
            {...attributes}
            {...listeners}
          >
            <GripVertical className="size-4" />
          </button>
        )}
        <span
          className={cn("size-2 shrink-0 rounded-full", dot[column.category])}
          title={column.category}
        />
        <h2 className="truncate text-sm font-semibold" title={column.title}>
          {column.title}
        </h2>
        <span
          className={cn(
            "mr-auto whitespace-nowrap rounded-md border bg-background px-1.5 text-xs tabular-nums text-muted-foreground",
            full && "bg-amber-100 text-amber-900"
          )}
          title={full ? tr("WIP limit reached") : tr("Work items")}
        >
          {visible && items.length !== column.tasks.length && items.length + " · "}
          {column.tasks.length}
          {column.wipLimit ? " / " + column.wipLimit : ""}
        </span>
        {admin && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  aria-label={tr("Options for") + " " + column.title}
                  variant="ghost"
                  size="icon-sm"
                />
              }
            >
              <MoreHorizontal />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setDialog("edit")}>
                <Pencil />
                {tr("Edit column")}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={column._count.tasks > 0}
                onClick={() => setDialog("delete")}
                className="text-destructive"
              >
                <Trash2 />
                {column.tasks.length
                  ? tr("Move all tasks first")
                  : column._count.tasks
                    ? tr("Restore archived tasks first")
                    : tr("Delete column")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      {full && (
        <p className="mx-3 mb-2 text-xs font-medium text-amber-800 dark:text-amber-400">
          {column.hardLimit ? tr("WIP limit reached") : tr("WIP warning")}
        </p>
      )}
      {(column.entryPolicy || column.exitPolicy || restricted || column.waiting) && (
        <details className="mx-3 mb-2 space-y-1 break-words rounded-lg bg-background/80 px-2 py-1.5 text-xs">
          <summary className="text-xs">{tr("Column policies")}</summary>
          {column.entryPolicy && (
            <p>
              <b>{tr("Entry")}</b> · {column.entryPolicy}
            </p>
          )}
          {column.exitPolicy && (
            <p>
              <b>{tr("Exit")}</b> · {column.exitPolicy}
            </p>
          )}
          {column.waiting && <p>{tr("Waiting stage")}</p>}
          {column.requireReady && <p>{tr("All prerequisites must be complete.")}</p>}
          {Array.isArray(column.allowedFrom) && column.allowedFrom.length > 0 && (
            <p>
              {tr("From")}{" "}
              {columns
                .filter(
                  (c) => Array.isArray(column.allowedFrom) && column.allowedFrom.includes(c.id)
                )
                .map((c) => c.title)
                .join(", ")}
            </p>
          )}
        </details>
      )}
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2">
        <SortableContext items={items.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          {items.map((task) => (
            <TaskCard
              compact={compact}
              sleDays={sleDays}
              locked={locked}
              boardId={column.boardId}
              key={task.id}
              task={task}
              pending={pending}
            />
          ))}
        </SortableContext>
        {!items.length && (
          <div className="grid min-h-24 place-items-center rounded-lg border border-dashed text-xs text-muted-foreground">
            {visible ? tr("No matches") : canEdit ? tr("Drop tasks here") : tr("No tasks")}
          </div>
        )}
      </div>
      {canEdit && !restricted && (
        <div className="border-t p-2">
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start text-muted-foreground"
            data-new-card=""
            disabled={capacityBlocked || (full && column.hardLimit)}
            onClick={() => setDialog("create")}
          >
            <Plus />
            {tr("Add task")}
          </Button>
        </div>
      )}
      {dialog === "create" && <TaskEditor columnId={column.id} close={close} />}
      {dialog === "edit" && (
        <ColumnEditor columns={columns} boardId={column.boardId} column={column} close={close} />
      )}
      {dialog === "delete" && (
        <Confirm title={tr("Delete column?")} close={close} action={() => deleteColumn(column.id)}>
          {tr("Remove “")}
          {column.title}
          {tr("” from this board?")}
        </Confirm>
      )}
    </section>
  );
}
