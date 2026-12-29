import { assigneeFields } from "@/features/users/projection";

export const taskInclude = {
  assignee: { select: assigneeFields },
  column: { select: { id: true, title: true, board: { select: { id: true, title: true } } } },
} as const;
