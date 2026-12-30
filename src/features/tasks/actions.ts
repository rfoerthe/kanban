"use server";

import { z } from "zod";
import { WorkflowError } from "./flow";
import { refreshTasks } from "./revalidate";
import { archive, restore } from "./archive";
import { requireRole } from "@/features/auth/session";
import { idSchema, versionSchema, positionSchema } from "@/lib/validation";
import type { Priority, TaskStatus } from "@/lib/types";
import { addTask, editTask, removeTask, placeTask } from "./service";
import { taskSchema, backlogSchema, editTaskSchema, type TaskInput } from "./schemas";

export async function createTask(
  columnId: string,
  title: string,
  description = "",
  priority: Priority = "MEDIUM",
  assigneeId: string | null = null,
  dueDate: string | null = null
) {
  const user = await requireRole(["ADMIN", "USER"]);
  const data = taskSchema.parse({ title, description, priority, assigneeId, dueDate });
  const task = await addTask(user, idSchema.parse(columnId), data);
  refreshTasks();
  return task;
}

export async function createBacklogTask(
  title: string,
  description = "",
  priority: Priority = "MEDIUM",
  status: TaskStatus = "OPEN",
  assigneeId: string | null = null,
  dueDate: string | null = null
) {
  const user = await requireRole(["ADMIN", "USER"]);
  const data = backlogSchema.parse({ title, description, priority, status, assigneeId, dueDate });
  const task = await addTask(user, null, data);
  refreshTasks();
  return task;
}

export async function updateTask(id: string, patch: Partial<TaskInput>, version: number) {
  const user = await requireRole(["ADMIN", "USER"]);
  const data = editTaskSchema.parse(patch);
  const task = await editTask(user, idSchema.parse(id), versionSchema.parse(version), data);
  refreshTasks();
  return task;
}

export async function deleteTask(id: string, version: number) {
  const user = await requireRole(["ADMIN"]);
  await removeTask(user, idSchema.parse(id), versionSchema.parse(version));
  refreshTasks();
}

export async function moveTask(id: string, columnId: string, position: number, version: number) {
  const user = await requireRole(["ADMIN", "USER"]);
  const target = { columnId: idSchema.parse(columnId), position: positionSchema.parse(position) };
  const task = await placeTask(user, idSchema.parse(id), versionSchema.parse(version), target);
  refreshTasks();
  return task;
}

export async function assignTaskToBoard(
  id: string,
  boardId: string,
  version: number,
  targetColumnId?: string
) {
  const user = await requireRole(["ADMIN", "USER"]);
  const target = {
    boardId: idSchema.parse(boardId),
    targetColumnId: idSchema.optional().parse(targetColumnId),
  };
  const task = await placeTask(user, idSchema.parse(id), versionSchema.parse(version), target);
  refreshTasks();
  return task;
}

export async function unassignTaskFromBoard(id: string, version: number) {
  const user = await requireRole(["ADMIN", "USER"]);
  const task = await placeTask(user, idSchema.parse(id), versionSchema.parse(version), null);
  refreshTasks();
  return task;
}

export async function archiveTask(id: string, version: number) {
  const user = await requireRole(["ADMIN", "USER"]);
  const task = await archive(user, idSchema.parse(id), versionSchema.parse(version));
  refreshTasks();
  return task;
}

export async function trashTask(id: string, version: number) {
  const user = await requireRole(["ADMIN", "USER"]);
  await archive(user, idSchema.parse(id), versionSchema.parse(version), true);
  refreshTasks();
}

export async function restoreTask(id: string, version: number) {
  const user = await requireRole(["ADMIN", "USER"]);
  const task = await restore(user, idSchema.parse(id), versionSchema.parse(version));
  refreshTasks();
  return task;
}

// Expected workflow rejections are safe to show. Unexpected errors still reach the error boundary.
export async function tryMove(
  id: string,
  version: number,
  target: { columnId: string; position: number } | { boardId: string; columnId?: string }
) {
  try {
    const parsed = z
      .union([
        z.strictObject({ boardId: idSchema, columnId: idSchema.optional() }),
        z.strictObject({ columnId: idSchema, position: positionSchema }),
      ])
      .parse(target);
    if ("boardId" in parsed) await assignTaskToBoard(id, parsed.boardId, version, parsed.columnId);
    else await moveTask(id, parsed.columnId, parsed.position, version);
    return { ok: true as const };
  } catch (error) {
    if (error instanceof WorkflowError) return { ok: false as const, message: error.message };
    throw error;
  }
}
