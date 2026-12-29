import type { TaskHistoryEntry } from "@/lib/types";

const labels: Record<TaskHistoryEntry["eventType"], string> = {
  CREATED: "Task created",
  TITLE_CHANGED: "Title changed",
  DESCRIPTION_CHANGED: "Description changed",
  PRIORITY_CHANGED: "Priority changed",
  STATUS_CHANGED: "Status changed",
  ASSIGNEE_CHANGED: "Assignee changed",
  DUE_DATE_CHANGED: "Due date changed",
  MOVED: "Task moved",
  BOARD_ASSIGNED: "Assigned to board",
  BOARD_REMOVED: "Removed from board",
  ARCHIVED: "Task archived",
  RESTORED: "Task restored",
  COMMENT_ADDED: "Comment added",
  COMMENT_EDITED: "Comment edited",
  COMMENT_DELETED: "Comment deleted",
  LABEL_ADDED: "Label added",
  LABEL_REMOVED: "Label removed",
  LEGACY: "Previous change",
};

function show(value: TaskHistoryEntry["oldValue"]): string {
  if (value == null) return "—";
  if (typeof value !== "object") return String(value);
  if (!Array.isArray(value)) {
    if (value.name) return String(value.name);
    if (value.username) return String(value.username);
    if (value.column)
      return [
        value.board,
        value.column,
        value.position == null ? "archived" : Number(value.position) + 1,
      ].join(" / ");
    if (value.title) return String(value.title);
  }
  return "—";
}

export function describeEvent(entry: TaskHistoryEntry) {
  if (entry.legacyType) return [entry.legacyType, entry.legacyDetail].filter(Boolean).join(" · ");
  const label = labels[entry.eventType];
  if (
    entry.eventType.startsWith("COMMENT_") ||
    entry.eventType === "CREATED" ||
    (!entry.oldValue && !entry.newValue)
  )
    return label;
  return label + " · " + show(entry.oldValue) + " → " + show(entry.newValue);
}
