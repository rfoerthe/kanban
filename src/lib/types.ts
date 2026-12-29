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

export type TaskHistoryEntry = {
  id: string;
  taskId: string;
  changeType: string;
  detail: string | null;
  username: string;
  createdAt: Date;
};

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
    board: { id: string; title: string };
  } | null;
};

export type BoardSummary = {
  id: string;
  title: string;
};

export type ColumnWithTasks = Column & {
  tasks: TaskWithRelations[];
};

export type BoardWithColumns = Board & {
  columns: ColumnWithTasks[];
};
