import { assigneeFields } from "@/features/users/projection";

export const columns = {
  orderBy: { position: "asc" },
  include: { tasks: { orderBy: { position: "asc" }, include: { assignee: { select: assigneeFields } } } },
} as const;
