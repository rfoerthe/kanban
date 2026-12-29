"use server";

import { prisma } from "@/lib/db/client";
import { requireAuth, requireRole, userFields } from "@/features/auth/session";
import { assigneeFields } from "./projection";
import type { SafeUser } from "@/lib/types";

export async function getUsers(): Promise<SafeUser[]> {
  await requireRole(["ADMIN"]);
  return prisma.user.findMany({ select: userFields, orderBy: { createdAt: "asc" } });
}

export async function getAssignableUsers() {
  await requireAuth();
  return prisma.user.findMany({ select: assigneeFields, orderBy: { firstName: "asc" } });
}
