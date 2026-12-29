"use server";

import { prisma } from "@/lib/prisma";
import { Prisma } from "@/generated/prisma/client";
import {
  issueSession, setSessionCookie, clearSession, getSession, requireAuth,
  requireRole, digest, userFields,
} from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/password";
import {
  createUserSchema, credentialsSchema, editUserSchema, idSchema, passwordSchema, roleSchema,
} from "@/lib/validation";
import type { SafeUser } from "@/lib/types";

type Result = { success: boolean; error?: string };
const invalidLogin = { success: false, error: "Invalid username or password" };
const duplicate = { success: false, error: "Username already exists" };
const lastAdmin = { success: false, error: "At least one administrator is required" };

function userError(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return duplicate;
  throw error;
}

async function reserveAttempt(key: string) {
  return prisma.$transaction(async (tx) => {
    await tx.loginAttempt.deleteMany({ where: { expiresAt: { lte: new Date() } } });
    const attempt = await tx.loginAttempt.upsert({
      where: { key },
      create: { key, count: 1, expiresAt: new Date(Date.now() + 15 * 60_000) },
      update: { count: { increment: 1 } },
    });
    return attempt.count <= 5;
  });
}

export async function login(username: string, password: string): Promise<Result & { user?: SafeUser }> {
  const parsed = credentialsSchema.safeParse({ username, password });
  if (!parsed.success) return invalidLogin;
  const key = digest(parsed.data.username.toLowerCase());
  if (!await reserveAttempt(key)) {
    return { success: false, error: "Too many sign-in attempts. Try again in 15 minutes." };
  }
  const account = await prisma.user.findUnique({ where: { username: parsed.data.username } });
  if (!await verifyPassword(password, account?.passwordHash ?? "") || !account) return invalidLogin;
  const upgraded = account.passwordHash.includes(":") ? await hashPassword(password) : null;
  const result = await prisma.$transaction(async (tx) => {
    // Recheck the credential after hashing so a concurrent reset wins.
    const user = await tx.user.findUnique({
      where: { id: account.id, passwordHash: account.passwordHash }, select: userFields,
    });
    if (!user || !roleSchema.safeParse(user.role).success) return null;
    if (upgraded) await tx.user.update({ where: { id: user.id }, data: { passwordHash: upgraded } });
    await tx.loginAttempt.deleteMany({ where: { key } });
    return { user, token: await issueSession(tx, user.id) };
  });
  if (!result) return invalidLogin;
  await setSessionCookie(result.token);
  return { success: true, user: result.user };
}

export async function logout() {
  await clearSession();
}

export async function getCurrentUser() {
  return getSession();
}

export async function createUser(data: {
  firstName: string; lastName: string; username: string; password: string; role: string;
}): Promise<Result> {
  await requireRole(["ADMIN"]);
  const parsed = createUserSchema.safeParse(data);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0].message };
  const { password, ...user } = parsed.data;
  try {
    await prisma.user.create({ data: { ...user, passwordHash: await hashPassword(password) } });
    return { success: true };
  } catch (error) {
    return userError(error);
  }
}

export async function getUsers(): Promise<SafeUser[]> {
  await requireRole(["ADMIN"]);
  return prisma.user.findMany({ select: userFields, orderBy: { createdAt: "asc" } });
}

async function isLastAdmin(tx: Prisma.TransactionClient, id: string) {
  return await tx.user.count({ where: { role: "ADMIN", id: { not: id } } }) === 0;
}

export async function updateUser(userId: string, data: {
  firstName?: string; lastName?: string; username?: string; role?: string;
}): Promise<Result> {
  await requireRole(["ADMIN"]);
  idSchema.parse(userId);
  const parsed = editUserSchema.safeParse(data);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0].message };
  try {
    return await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { id: userId } });
      if (!user) return { success: false, error: "User not found" };
      const role = parsed.data.role;
      if (user.role === "ADMIN" && role && role !== "ADMIN" && await isLastAdmin(tx, userId)) {
        return lastAdmin;
      }
      await tx.user.update({ where: { id: userId }, data: parsed.data });
      return { success: true };
    });
  } catch (error) {
    return userError(error);
  }
}

export async function deleteUser(userId: string): Promise<Result> {
  const current = await requireRole(["ADMIN"]);
  idSchema.parse(userId);
  if (current.id === userId) return { success: false, error: "You cannot delete your own account" };
  return prisma.$transaction(async (tx) => {
    if (await isLastAdmin(tx, userId)) return lastAdmin;
    const { count } = await tx.user.deleteMany({ where: { id: userId } });
    return count ? { success: true } : { success: false, error: "User not found" };
  });
}

async function replacePassword(userId: string, password: string, currentHash?: string): Promise<Result> {
  const parsed = passwordSchema.safeParse(password);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0].message };
  const passwordHash = await hashPassword(parsed.data);
  const result = await prisma.$transaction(async (tx) => {
    const { count } = await tx.user.updateMany({
      where: { id: userId, passwordHash: currentHash }, data: { passwordHash },
    });
    if (!count) return null;
    await tx.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
    return { token: currentHash ? await issueSession(tx, userId) : null };
  });
  if (!result) return { success: false, error: "Account changed. Please try again." };
  if (result.token) await setSessionCookie(result.token);
  return { success: true };
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<Result> {
  const current = await requireAuth();
  const user = await prisma.user.findUniqueOrThrow({ where: { id: current.id } });
  if (!credentialsSchema.safeParse({ username: user.username, password: currentPassword }).success
    || !await verifyPassword(currentPassword, user.passwordHash)) {
    return { success: false, error: "Current password is incorrect" };
  }
  return replacePassword(user.id, newPassword, user.passwordHash);
}

export async function resetPassword(userId: string, newPassword: string): Promise<Result> {
  const current = await requireRole(["ADMIN"]);
  const result = await replacePassword(idSchema.parse(userId), newPassword);
  if (result.success && current.id === userId) await clearSession();
  return result;
}
