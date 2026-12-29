import type { ColumnCategory, TaskStatus } from "@/lib/types";

export function columnStatus(category: ColumnCategory): TaskStatus {
  return category === "DONE" ? "DONE" : "OPEN";
}

export function completion(status: TaskStatus, previous: Date | null = null) {
  return status === "DONE" ? previous ?? new Date() : null;
}
