import type { TaskWithRelations, Priority } from "@/lib/types";
import { cn } from "@/lib/utils";

const priorityStyle = {
  LOW: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  MEDIUM: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  HIGH: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300",
};
const statusStyle = {
  OPEN: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  PLANNED: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300",
  DONE: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  CANCELLED: "bg-muted text-muted-foreground",
};
const tag = "inline-flex rounded-md px-2 py-0.5 text-xs font-medium";
export function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <span className={cn(tag, priorityStyle[priority])}>
      {{ LOW: "Low", MEDIUM: "Medium", HIGH: "High" }[priority]}
    </span>
  );
}

export function StatusBadge({ task }: { task: TaskWithRelations }) {
  const status = task.status === "OPEN" && task.columnId ? "PLANNED" : task.status;
  return (
    <span className={cn(tag, statusStyle[status])}>
      {{ OPEN: "Open", PLANNED: "Planned", DONE: "Done", CANCELLED: "Cancelled" }[status]}
    </span>
  );
}

export function dateLabel(date: Date) {
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}
