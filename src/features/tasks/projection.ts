import { assigneeFields } from "@/features/users/projection";

export const labelFields = { id: true, name: true, color: true, scope: true } as const;

export const cardInclude = {
  assignee: { select: assigneeFields },
  labels: { select: { label: { select: labelFields } }, orderBy: { label: { nameKey: "asc" } } },
  _count: { select: { comments: true } },
} as const;

export const taskInclude = {
  ...cardInclude,
  column: {
    select: {
      id: true,
      title: true,
      board: { select: { id: true, title: true, visibility: true } },
    },
  },
} as const;
