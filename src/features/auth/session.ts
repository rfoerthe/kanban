import "server-only";
import { cache } from "react";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db/client";
import { roleSchema } from "@/features/auth/schemas";
import type { UserRole } from "@/lib/types";
import type { Prisma } from "@/generated/prisma/client";

const cookieName = "kanban_session";
const maxAge = 7 * 24 * 60 * 60;
export const userFields = {
  id: true,
  firstName: true,
  lastName: true,
  username: true,
  role: true,
  createdAt: true,
} as const;

export function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export async function currentHash() {
  const value = (await cookies()).get(cookieName)?.value;
  return value && /^[a-f0-9]{64}$/.test(value) ? digest(value) : null;
}

export async function issueSession(tx: Prisma.TransactionClient, userId: string) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + maxAge * 1000);
  const previous = await currentHash();
  if (previous) {
    await tx.session.updateMany({
      where: { tokenHash: previous },
      data: { revokedAt: new Date() },
    });
  }
  await tx.session.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  await tx.session.create({ data: { tokenHash: digest(token), expiresAt, userId } });
  return token;
}

export async function setSessionCookie(token: string) {
  (await cookies()).set(cookieName, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  });
}

export const getSession = cache(async function getSession() {
  const tokenHash = await currentHash();
  if (!tokenHash) return null;
  const session = await prisma.session.findUnique({
    where: { tokenHash, revokedAt: null, expiresAt: { gt: new Date() } },
    select: { user: { select: userFields } },
  });
  if (!session || !roleSchema.safeParse(session.user.role).success) return null;
  return session.user;
});

export async function clearSession() {
  const tokenHash = await currentHash();
  if (tokenHash) {
    await prisma.session.updateMany({ where: { tokenHash }, data: { revokedAt: new Date() } });
  }
  (await cookies()).delete(cookieName);
}

export async function requireAuth() {
  const user = await getSession();
  if (!user) throw new Error("Unauthorized");
  return user;
}

export async function requireRole(allowedRoles: UserRole[]) {
  const user = await requireAuth();
  if (!allowedRoles.some((role) => role === user.role)) throw new Error("Forbidden");
  return user;
}
