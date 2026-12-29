"use client";

import Link from "next/link";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { CalendarDays, GripVertical, MessageSquare } from "lucide-react";
import { useCanEdit } from "@/components/workspace";
import type { TaskWithRelations } from "@/lib/types";
import { cn } from "@/lib/utils";
import { PriorityBadge, dateLabel } from "./task-badges";
import { LabelList } from "./task-labels";
import { TaskOptions } from "./task-options";

const card = "shrink-0 rounded-lg border bg-card p-3 shadow-xs";

export function CardPreview({ task }: { task: TaskWithRelations }) {
  return (
    <div className={cn(card, "rotate-2 break-words text-sm font-medium shadow-lg")}>
      {task.title}
    </div>
  );
}

export function TaskCard({
  task,
  pending,
  boardId,
}: {
  task: TaskWithRelations;
  pending: boolean;
  boardId: string;
}) {
  const canEdit = useCanEdit(boardId);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { type: "task", task },
    disabled: !canEdit || pending,
  });
  const assignee = task.assignee;
  return (
    <article
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(card, "hover:border-ring/60", isDragging && "opacity-30")}
    >
      <div className="flex items-start gap-1.5">
        {canEdit && (
          <button
            className="mt-0.5 cursor-grab touch-none text-muted-foreground"
            aria-label={"Move task " + task.title}
            {...attributes}
            {...listeners}
          >
            <GripVertical className="size-4" />
          </button>
        )}
        <Link
          prefetch={false}
          href={"/tasks/" + task.id}
          className="min-w-0 flex-1 break-words text-sm font-medium leading-snug hover:underline"
        >
          {task.title}
        </Link>
        <TaskOptions task={task} boardId={boardId} />
      </div>
      <LabelList task={task} />
      {task.description && (
        <p className="mt-1.5 line-clamp-2 break-words text-xs text-muted-foreground">
          {task.description}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <PriorityBadge priority={task.priority} />
        {task.dueDate && (
          <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
            <CalendarDays className="size-3" />
            {dateLabel(task.dueDate)}
          </span>
        )}
        {task._count.comments > 0 && (
          <span
            className="flex items-center gap-1 text-[11px] text-muted-foreground"
            aria-label={task._count.comments + " comments"}
          >
            <MessageSquare className="size-3" />
            {task._count.comments}
          </span>
        )}
        {assignee && (
          <span
            className="ml-auto grid size-6 place-items-center rounded-full bg-muted text-[11px] font-semibold"
            title={assignee.firstName + " " + assignee.lastName}
          >
            {assignee.firstName[0]}
            {assignee.lastName[0]}
          </span>
        )}
      </div>
    </article>
  );
}
