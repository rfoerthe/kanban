"use server";

import { revalidatePath } from "next/cache";
import { idSchema } from "@/lib/validation";
import { clearSession, requireRole } from "@/features/auth/session";
import { replacePassword } from "@/features/auth/service";
import { createUserSchema, editUserSchema } from "./schemas";
import { audit } from "@/features/boards/management";
import { addUser, editUser, removeUser } from "./service";

type Result = { success: boolean; error?: string };

export async function createUser(data: {
  firstName: string;
  lastName: string;
  username: string;
  password: string;
  role: string;
}): Promise<Result> {
  const current = await requireRole(["ADMIN"]);
  const parsed = createUserSchema.safeParse(data);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0].message };
  const result = await addUser(parsed.data);
  if (result.success) await audit(current, "USER_CREATED", parsed.data.username);
  if (result.success) revalidatePath("/(workspace)", "layout");
  return result;
}

export async function updateUser(
  userId: string,
  data: {
    firstName?: string;
    lastName?: string;
    username?: string;
    role?: string;
  }
): Promise<Result> {
  const current = await requireRole(["ADMIN"]);
  idSchema.parse(userId);
  const parsed = editUserSchema.safeParse(data);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0].message };
  const result = await editUser(current, userId, parsed.data);
  if (result.success) await audit(current, "USER_UPDATED", userId + " " + (parsed.data.role ?? ""));
  if (result.success) revalidatePath("/(workspace)", "layout");
  return result;
}

export async function deleteUser(userId: string): Promise<Result> {
  const current = await requireRole(["ADMIN"]);
  const result = await removeUser(current, idSchema.parse(userId));
  if (result.success) await audit(current, "USER_DELETED", userId);
  if (result.success) revalidatePath("/(workspace)", "layout");
  return result;
}

export async function resetPassword(userId: string, newPassword: string): Promise<Result> {
  const current = await requireRole(["ADMIN"]);
  const result = await replacePassword(idSchema.parse(userId), newPassword);
  if (result.success) await audit(current, "PASSWORD_RESET", userId);
  if (result.success && current.id === userId) await clearSession();
  return result;
}
