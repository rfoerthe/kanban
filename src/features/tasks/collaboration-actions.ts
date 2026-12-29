"use server";

import { requireRole } from "@/features/auth/session";
import { idSchema, versionSchema } from "@/lib/validation";
import { refreshTasks } from "./revalidate";
import { commentSchema, labelSchema, type LabelInput } from "./schemas";
import { postComment, editComment, removeComment } from "./comments";
import { attachLabel, detachLabel } from "./labels";

export async function addComment(taskId: string, body: string) {
  const user = await requireRole(["ADMIN", "USER"]);
  const comment = await postComment(user, idSchema.parse(taskId), commentSchema.parse(body));
  refreshTasks();
  return comment;
}

export async function updateComment(taskId: string, id: string, version: number, body: string) {
  const user = await requireRole(["ADMIN", "USER"]);
  const comment = await editComment(
    user,
    idSchema.parse(taskId),
    idSchema.parse(id),
    versionSchema.parse(version),
    commentSchema.parse(body)
  );
  refreshTasks();
  return comment;
}

export async function deleteComment(taskId: string, id: string, version: number) {
  const user = await requireRole(["ADMIN", "USER"]);
  await removeComment(
    user,
    idSchema.parse(taskId),
    idSchema.parse(id),
    versionSchema.parse(version)
  );
  refreshTasks();
}

export async function addTaskLabel(taskId: string, version: number, input: LabelInput) {
  const user = await requireRole(["ADMIN", "USER"]);
  const label = await attachLabel(
    user,
    idSchema.parse(taskId),
    versionSchema.parse(version),
    labelSchema.parse(input)
  );
  refreshTasks();
  return label;
}

export async function removeTaskLabel(taskId: string, version: number, labelId: string) {
  const user = await requireRole(["ADMIN", "USER"]);
  await detachLabel(
    user,
    idSchema.parse(taskId),
    versionSchema.parse(version),
    idSchema.parse(labelId)
  );
  refreshTasks();
}
