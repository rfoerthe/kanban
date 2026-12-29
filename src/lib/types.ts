import type { Board, Column, Task } from "@/generated/prisma/client";

import type { UserRole } from "@/generated/prisma/enums";
export type { Priority, TaskStatus, UserRole, ColumnCategory } from "@/generated/prisma/enums";

export type SafeUser = {
  id: string;
  firstName: string;
  lastName: string;
  username: string;
  role: UserRole;
  createdAt: Date;
};

export type { TaskHistory as TaskHistoryEntry } from "@/generated/prisma/client";

export type TaskAssignee = {
  id: string;
  firstName: string;
  lastName: string;
  username: string;
};

export type TaskWithRelations = Task & {
  assignee: TaskAssignee | null;
};

export type BacklogTask = Task & {
  assignee: TaskAssignee | null;
  column: {
    id: string;
    title: string;
    board: { id: string; title: string };
  } | null;
};

export type BoardSummary = {
  id: string;
  title: string;
  _count: { columns: number };
};

export type ColumnWithTasks = Column & {
  tasks: TaskWithRelations[];
};

export type BoardWithColumns = Board & {
  columns: ColumnWithTasks[];
};
