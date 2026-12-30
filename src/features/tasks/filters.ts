import { z } from "zod";
import { idSchema } from "@/lib/validation";
import { prioritySchema, statusSchema } from "./schemas";

export const pageSize = 20;
const filters = z.object({
  q: z.string().trim().max(200).catch(""),
  board: idSchema.catch(""),
  label: idSchema.catch(""),
  view: z.enum(["archive", "trash", "backlog", "templates"]).optional().catch(undefined),
  status: statusSchema
    .or(z.enum(["PLANNED", "READY", "IN_PROGRESS", "BLOCKED", "LATE", "TODAY"]))
    .optional()
    .catch(undefined),
  priority: prioritySchema.optional().catch(undefined),
  assignee: z.enum(["me", "none"]).optional().catch(undefined),
  sort: z
    .enum(["title", "due", "priority", "oldest", "updated", "assignee"])
    .optional()
    .catch(undefined),
  page: z.coerce.number().int().positive().max(1_000_000).catch(1),
});
export type Filters = z.infer<typeof filters>;

export function parseFilters(input: Record<string, string | string[] | undefined>) {
  return filters.parse(input);
}

export function taskPageUrl(filters: Filters, page: number) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...filters, page })) {
    if (value && !(key === "page" && value === 1)) search.set(key, String(value));
  }
  return search.size ? "/tasks?" + search.toString() : "/tasks";
}
