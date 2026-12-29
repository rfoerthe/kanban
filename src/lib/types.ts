import type { Prisma, User } from "@/generated/prisma/client";
import type { cardInclude, taskInclude, labelFields } from "@/features/tasks/projection";
import type { columns } from "@/features/boards/projection";
import type { getBoardSummaries } from "@/features/boards/queries";

export type {
  Priority,
  TaskStatus,
  UserRole,
  ColumnCategory,
  BoardVisibility,
  BoardRole,
  LabelColor,
} from "@/generated/prisma/enums";
export type { TaskHistory as TaskHistoryEntry } from "@/generated/prisma/client";

export type SafeUser = Pick<
  User,
  "id" | "firstName" | "lastName" | "username" | "role" | "createdAt"
>;
export type TaskAssignee = Pick<SafeUser, "id" | "firstName" | "lastName" | "username">;
export type TaskWithRelations = Prisma.TaskGetPayload<{ include: typeof cardInclude }>;
export type BacklogTask = Prisma.TaskGetPayload<{ include: typeof taskInclude }>;
export type TaskLabel = Prisma.LabelGetPayload<{ select: typeof labelFields }>;
export type BoardSummary = Awaited<ReturnType<typeof getBoardSummaries>>[number];
export type BoardWithColumns = Prisma.BoardGetPayload<{ include: { columns: typeof columns } }>;
export type ColumnWithTasks = BoardWithColumns["columns"][number];
