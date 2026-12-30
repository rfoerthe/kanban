"use client";
import { useTranslator } from "@/features/i18n/locale";

import Link from "next/link";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  PanelRightOpen,
  Paperclip,
  ListChecks,
  Ban,
  CalendarDays,
  GripVertical,
  MessageSquare,
} from "lucide-react";
import { useCanEdit, useWorkspace } from "@/components/workspace";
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
  compact,
  locked,
  sleDays,
}: {
  task: TaskWithRelations;
  pending: boolean;
  boardId: string;
  compact?: boolean;
  locked?: boolean;
  sleDays?: number | null;
}) {
  const tr = useTranslator();

  const canEdit = useCanEdit(boardId) && !locked;
  const { now } = useWorkspace();
  const age =
    task.startedAt && task.status === "OPEN" ? (now - Number(task.startedAt)) / 86400000 : 0;
  const late =
    task.status === "OPEN" &&
    task.dueDate &&
    task.dueDate.toISOString().slice(0, 10) < new Date(now).toISOString().slice(0, 10);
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
      className={cn(
        card,
        "group/card",
        compact && "p-2",
        task.blockedAt && "border-rose-400",
        "hover:border-ring/60",
        isDragging && "opacity-30"
      )}
    >
      <div className="mb-1 flex items-center gap-2 text-[11px] font-medium text-muted-foreground">
        <span className="font-mono">KAN-{task.ticket?.number}</span>
        {task.project && <span className="truncate">{task.project}</span>}
        {age > 0 && (
          <span
            title={
              sleDays && age >= sleDays
                ? tr("SLE exceeded")
                : sleDays && age >= sleDays * 0.8
                  ? tr("Approaching SLE")
                  : tr("Started") + " · " + dateLabel(task.startedAt!, tr.language)
            }
            className={cn(
              "whitespace-nowrap",
              sleDays && age >= sleDays * 0.8 ? "text-amber-700 dark:text-amber-300" : "",
              sleDays && age >= sleDays && "text-destructive"
            )}
          >
            {age < 1 / 24
              ? tr("Just started")
              : age < 1
                ? Math.floor(age * 24) + " h"
                : Math.floor(age) + " " + tr("d")}
          </span>
        )}
        <Link
          prefetch={false}
          aria-label={tr("Quick view KAN-") + task.ticket?.number}
          href={"/boards/" + boardId + "?card=" + task.id}
          scroll={false}
          className="ml-auto rounded p-1 hover:bg-muted"
        >
          <PanelRightOpen className="size-3.5" />
        </Link>
      </div>
      {task.blockedAt && (
        <p className="mb-2 flex items-center gap-1 rounded bg-rose-100 px-2 py-1 text-xs font-medium text-rose-900 dark:bg-rose-950 dark:text-rose-200">
          <Ban className="size-3 shrink-0" />
          <span className="truncate" title={task.blockReason ?? ""}>
            {task.blockReason}
          </span>
        </p>
      )}
      <div className="flex items-start gap-1.5">
        {canEdit && (
          <button
            className="mt-0.5 cursor-grab touch-none text-muted-foreground"
            aria-label={tr("Move task") + " " + task.title}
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
      {!compact && task.description && (
        <p className="mt-1.5 line-clamp-2 break-words text-xs text-muted-foreground">
          {task.description}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <PriorityBadge priority={task.priority} />
        {task.dueDate && (
          <span
            className={cn(
              "flex items-center gap-1 text-[11px]",
              late ? "font-semibold text-destructive" : "text-muted-foreground"
            )}
          >
            <CalendarDays className="size-3" />
            {dateLabel(task.dueDate, tr.language)}
          </span>
        )}
        {task.checklist.length > 0 && (
          <span className="tool-row gap-1 text-[11px]">
            <ListChecks className="size-3" />
            {task.checklist.filter((c) => c.done).length}/{task.checklist.length}
          </span>
        )}
        {task._count.attachments > 0 && (
          <span className="tool-row gap-1 text-[11px]">
            <Paperclip className="size-3" />
            {task._count.attachments}
          </span>
        )}
        {task.people.length > 0 && (
          <span className="hint" title={task.people.map((p) => p.user.username).join(", ")}>
            +{task.people.length}
          </span>
        )}
        {task._count.comments > 0 && (
          <span
            className="flex items-center gap-1 text-[11px] text-muted-foreground"
            aria-label={task._count.comments + " " + tr("comments")}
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
