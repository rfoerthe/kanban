"use server";

import { idSchema } from "@/lib/validation";
import { clearSession, requireRole } from "@/features/auth/session";
import { replacePassword } from "@/features/auth/service";
import { createUserSchema, editUserSchema } from "./schemas";
import { addUser, editUser, removeUser } from "./service";

type Result = { success: boolean; error?: string };

export async function createUser(data: {
  firstName: string; lastName: string; username: string; password: string; role: string;
}): Promise<Result> {
  await requireRole(["ADMIN"]);
  const parsed = createUserSchema.safeParse(data);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0].message };
  return addUser(parsed.data);
}

export async function updateUser(userId: string, data: {
  firstName?: string; lastName?: string; username?: string; role?: string;
}): Promise<Result> {
  await requireRole(["ADMIN"]);
  idSchema.parse(userId);
  const parsed = editUserSchema.safeParse(data);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0].message };
  return editUser(userId, parsed.data);
}

export async function deleteUser(userId: string): Promise<Result> {
  const current = await requireRole(["ADMIN"]);
  return removeUser(current, idSchema.parse(userId));
}

export async function resetPassword(userId: string, newPassword: string): Promise<Result> {
  const current = await requireRole(["ADMIN"]);
  const result = await replacePassword(idSchema.parse(userId), newPassword);
  if (result.success && current.id === userId) await clearSession();
  return result;
}
