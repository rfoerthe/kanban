import { z } from "zod";
import type { TaskWithRelations } from "@/lib/types";
export const viewSchema = z.strictObject({
  q: z.string().max(200),
  assignee: z.string().max(128),
  priority: z.string().max(12),
  label: z.string().max(128),
  due: z.enum(["", "today", "late", "week", "blocked", "none"]),
  lane: z.enum(["", "assignee", "priority", "label", "project"]),
  compact: z.boolean(),
});
export type View = z.infer<typeof viewSchema>;
export const defaultView: View = {
  q: "",
  assignee: "",
  priority: "",
  label: "",
  due: "",
  lane: "",
  compact: false,
};

export function matches(t: TaskWithRelations, v: View, me: string, today: string) {
  const key = "KAN-" + t.ticket?.number;
  const query = v.q.trim().toLowerCase();
  if (
    query &&
    ![t.title, t.description, t.project, key].some((s) => s?.toLowerCase().includes(query))
  )
    return false;
  if (v.assignee === "none" && (t.assigneeId || t.people.length)) return false;
  if (v.assignee && v.assignee !== "none") {
    const id = v.assignee === "me" ? me : v.assignee;
    if (t.assigneeId !== id && !t.people.some((p) => p.user.id === id)) return false;
  }
  if (v.priority && v.priority !== t.priority) return false;
  if (v.label && !t.labels.some(({ label }) => label.id === v.label)) return false;
  const due = t.dueDate?.toISOString().slice(0, 10);
  switch (v.due) {
    case "late":
      return !!due && due < today && t.status === "OPEN";
    case "today":
      return due === today;
    case "week":
      return !!due && due >= today && +new Date(due) < +new Date(today) + 7 * 86400000;
    case "blocked":
      return !!t.blockedAt;
    case "none":
      return !due;
    default:
      return true;
  }
}

export function lanes(t: TaskWithRelations, lane: View["lane"]) {
  switch (lane) {
    case "priority":
      return [t.priority];
    case "assignee":
      return [
        ...new Set(
          [t.assignee?.username, ...t.people.map((p) => p.user.username)].filter(
            (n): n is string => !!n
          )
        ),
      ];
    case "label":
      return t.labels.map(({ label }) => label.name);
    case "project":
      return t.project ? [t.project] : [];
    default:
      return [];
  }
}
