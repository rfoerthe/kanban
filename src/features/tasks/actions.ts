"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/features/auth/session";
import { idSchema, versionSchema, positionSchema } from "@/lib/validation";
import type { Priority, TaskStatus } from "@/lib/types";
import { addTask, editTask, removeTask, placeTask } from "./service";
import { taskSchema, backlogSchema, editTaskSchema, editBacklogSchema, type TaskInput } from "./schemas";

function refreshTasks() {
  revalidatePath("/tasks");
  revalidatePath("/(workspace)/tasks/[id]", "page");
  revalidatePath("/(workspace)/boards/[id]", "page");
}

export async function createTask(
  columnId: string, title: string, description = "", priority: Priority = "MEDIUM", assigneeId: string | null = null, dueDate: string | null = null,
) {
  const user = await requireRole(["ADMIN", "USER"]);
  const data = taskSchema.parse({ title, description, priority, assigneeId, dueDate });
  const task = await addTask(user, idSchema.parse(columnId), data);
  refreshTasks();
  return task;
}

export async function createBacklogTask(
  title: string, description = "", priority: Priority = "MEDIUM", status: TaskStatus = "OPEN", assigneeId: string | null = null, dueDate: string | null = null,
) {
  const user = await requireRole(["ADMIN", "USER"]);
  const data = backlogSchema.parse({ title, description, priority, status, assigneeId, dueDate });
  const task = await addTask(user, null, data);
  refreshTasks();
  return task;
}

export async function updateTask(id: string, patch: Partial<Omit<TaskInput, "status">>, version: number) {
  const user = await requireRole(["ADMIN", "USER"]);
  const data = editTaskSchema.parse(patch);
  const task = await editTask(user, idSchema.parse(id), versionSchema.parse(version), data);
  refreshTasks();
  return task;
}

export async function updateBacklogTask(id: string, patch: Partial<TaskInput>, version: number) {
  const user = await requireRole(["ADMIN", "USER"]);
  const data = editBacklogSchema.parse(patch);
  const task = await editTask(user, idSchema.parse(id), versionSchema.parse(version), data);
  refreshTasks();
  return task;
}

export async function deleteTask(id: string, version: number) {
  await requireRole(["ADMIN", "USER"]);
  await removeTask(idSchema.parse(id), versionSchema.parse(version));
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
