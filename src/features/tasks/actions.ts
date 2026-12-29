"use server";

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
  const user = await requireRole(["ADMIN", "USER"]);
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

export async function assignTaskToBoard(id: string, boardId: string, version: number) {
  const user = await requireRole(["ADMIN", "USER"]);
  const target = { boardId: idSchema.parse(boardId) };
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

export async function restoreTask(id: string, version: number) {
  const user = await requireRole(["ADMIN", "USER"]);
  const task = await restore(user, idSchema.parse(id), versionSchema.parse(version));
  refreshTasks();
  return task;
}
