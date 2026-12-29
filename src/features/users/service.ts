import "server-only";
import type { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db/client";
import { hashPassword } from "@/features/auth/password";
import { recordMany } from "@/features/tasks/history";
import type { SafeUser } from "@/lib/types";
import type { createUserSchema, editUserSchema } from "./schemas";

type Result = { success: boolean; error?: string };
const duplicate = { success: false, error: "Username already exists" };
const lastAdmin = { success: false, error: "At least one administrator is required" };

function userError(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return duplicate;
  throw error;
}

export async function addUser({ password, ...user }: z.infer<typeof createUserSchema>): Promise<Result> {
  try {
    await prisma.user.create({ data: { ...user, passwordHash: await hashPassword(password) } });
    return { success: true };
  } catch (error) {
    return userError(error);
  }
}

async function isLastAdmin(tx: Prisma.TransactionClient, id: string) {
  return await tx.user.count({ where: { role: "ADMIN", id: { not: id } } }) === 0;
}

export async function editUser(userId: string, data: z.infer<typeof editUserSchema>): Promise<Result> {
  try {
    return await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { id: userId } });
      if (!user) return { success: false, error: "User not found" };
      const role = data.role;
      if (user.role === "ADMIN" && role && role !== "ADMIN" && await isLastAdmin(tx, userId)) {
        return lastAdmin;
      }
      await tx.user.update({ where: { id: userId }, data: data });
      return { success: true };
    });
  } catch (error) {
    return userError(error);
  }
}

export async function removeUser(current: SafeUser, userId: string): Promise<Result> {
  if (current.id === userId) return { success: false, error: "You cannot delete your own account" };
  return prisma.$transaction(async (tx) => {
    if (await isLastAdmin(tx, userId)) return lastAdmin;
    const user = await tx.user.findUnique({ where: { id: userId }, select: { id: true, username: true } });
    if (!user) return { success: false, error: "User not found" };
    const tasks = await tx.task.findMany({ where: { assigneeId: userId }, select: { id: true } });
    if (tasks.length) {
      await tx.task.updateMany({
        where: { assigneeId: userId },
        data: { assigneeId: null, version: { increment: 1 }, updatedById: current.id },
      });
      await recordMany(tx, current, tasks.map(({ id }) => ({
        taskId: id, eventType: "ASSIGNEE_CHANGED", oldValue: user,
      })));
    }
    await tx.user.delete({ where: { id: userId } });
    return { success: true };
  });
}
