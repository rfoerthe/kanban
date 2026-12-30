import { assigneeFields } from "@/features/users/projection";

export const labelFields = { id: true, name: true, color: true, scope: true } as const;
export const ticketFields = { select: { number: true } } as const;
export const cardInclude = {
  ticket: ticketFields,
  assignee: { select: assigneeFields },
  people: { where: { kind: "ASSIGNEE" }, select: { user: { select: assigneeFields } } },
  checklist: { select: { id: true, done: true, title: true }, orderBy: { id: "asc" } },
  labels: { select: { label: { select: labelFields } }, orderBy: { label: { nameKey: "asc" } } },
  _count: { select: { comments: true, attachments: true, links: true, inbound: true } },
} as const;

export const taskInclude = {
  ...cardInclude,
  column: {
    select: {
      id: true,
      title: true,
      category: true,
      board: { select: { id: true, title: true, visibility: true, sleDays: true } },
    },
  },
} as const;
