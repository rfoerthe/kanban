"use client";
import { useTranslator } from "@/features/i18n/locale";
import type { TaskWithRelations, Priority } from "@/lib/types";
import { cn } from "@/lib/utils";

const priorityStyle = {
  LOW: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  MEDIUM: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  HIGH: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300",
};
const statusStyle = {
  OPEN: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  IN_PROGRESS: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300",
  PLANNED: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300",
  DONE: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  CANCELLED: "bg-muted text-muted-foreground",
};
const tag = "inline-flex whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium";
export function PriorityBadge({ priority }: { priority: Priority }) {
  const tr = useTranslator();

  return (
    <span className={cn(tag, priorityStyle[priority])}>
      {{ LOW: tr("Low"), MEDIUM: tr("Medium"), HIGH: tr("High") }[priority]}
    </span>
  );
}

export function StatusBadge({ task }: { task: TaskWithRelations }) {
  const tr = useTranslator();

  const column = "column" in task ? (task.column as { category: string } | null) : null;
  const active = column ? column.category === "IN_PROGRESS" : !!task.startedAt;
  const status =
    task.status === "OPEN"
      ? active
        ? "IN_PROGRESS"
        : task.columnId
          ? "PLANNED"
          : "OPEN"
      : task.status;
  return (
    <span className={cn(tag, statusStyle[status])}>
      {
        {
          IN_PROGRESS: tr("In progress"),
          OPEN: tr("Open"),
          PLANNED: tr("Planned"),
          DONE: tr("Done"),
          CANCELLED: tr("Cancelled"),
        }[status]
      }
    </span>
  );
}

export function dateLabel(date: Date, language = "en") {
  return date.toLocaleDateString(language === "de" ? "de-DE" : "en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}
