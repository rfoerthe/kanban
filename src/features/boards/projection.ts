import { cardInclude } from "@/features/tasks/projection";

export const columns = {
  orderBy: { position: "asc" },
  include: {
    _count: { select: { tasks: true } },
    tasks: {
      where: { archivedAt: null },
      orderBy: { position: "asc" },
      include: cardInclude,
    },
  },
} as const;
