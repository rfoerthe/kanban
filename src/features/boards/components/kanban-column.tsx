"use client";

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

export function KanbanColumn({ column, pending }: { column: ColumnWithTasks; pending: boolean }) {
  const { user } = useWorkspace();
  const admin = user.role === "ADMIN";
  const canEdit = useCanEdit(column.boardId);
  const [dialog, setDialog] = useState<"create" | "edit" | "delete" | null>(null);
  const close = () => setDialog(null);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging, isOver } =
    useSortable({
      id: column.id,
      data: { type: "column", column },
      disabled: { draggable: !admin || pending, droppable: false },
    });

  return (
    <section
      ref={setNodeRef}
      aria-label={column.title}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "flex w-72 max-w-[85vw] shrink-0 flex-col rounded-xl border bg-muted/70",
        isDragging && "opacity-50",
        isOver && "ring-2 ring-ring/30"
      )}
    >
      <div className="flex items-center gap-2 p-3">
        {admin && (
          <button
            aria-label={"Move column " + column.title}
            disabled={pending}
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
        <span className="mr-auto rounded-md border bg-background px-1.5 text-xs text-muted-foreground">
          {column.tasks.length}
        </span>
        {admin && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button aria-label={"Options for " + column.title} variant="ghost" size="icon-sm" />
              }
            >
              <MoreHorizontal />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setDialog("edit")}>
                <Pencil />
                Edit column
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={column._count.tasks > 0}
                onClick={() => setDialog("delete")}
                className="text-destructive"
              >
                <Trash2 />
                {column.tasks.length
                  ? "Move all tasks first"
                  : column._count.tasks
                    ? "Restore archived tasks first"
                    : "Delete column"}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2">
        <SortableContext
          items={column.tasks.map((t) => t.id)}
          strategy={verticalListSortingStrategy}
        >
          {column.tasks.map((task) => (
            <TaskCard boardId={column.boardId} key={task.id} task={task} pending={pending} />
          ))}
        </SortableContext>
        {!column.tasks.length && (
          <div className="grid min-h-24 place-items-center rounded-lg border border-dashed text-xs text-muted-foreground">
            {canEdit ? "Drop tasks here" : "No tasks"}
          </div>
        )}
      </div>
      {canEdit && (
        <div className="border-t p-2">
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start text-muted-foreground"
            onClick={() => setDialog("create")}
          >
            <Plus />
            Add task
          </Button>
        </div>
      )}
      {dialog === "create" && <TaskEditor columnId={column.id} close={close} />}
      {dialog === "edit" && <ColumnEditor boardId={column.boardId} column={column} close={close} />}
      {dialog === "delete" && (
        <Confirm title="Delete column?" close={close} action={() => deleteColumn(column.id)}>
          Remove “{column.title}” from this board?
        </Confirm>
      )}
    </section>
  );
}
