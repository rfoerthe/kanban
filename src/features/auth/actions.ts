"use server";

import { clearSession, getSession, requireAuth } from "./session";
import { authenticate, changeOwnPassword } from "./service";

export async function login(username: string, password: string) {
  return authenticate(username, password);
}

export async function logout() {
  await clearSession();
}

export async function getCurrentUser() {
  return getSession();
}

export async function changePassword(currentPassword: string, newPassword: string) {
  const current = await requireAuth();
  return changeOwnPassword(current.id, currentPassword, newPassword);
}
