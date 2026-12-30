import "server-only";
import { prisma } from "@/lib/db/client";
import { issueSession, setSessionCookie, digest, userFields } from "./session";
import { hashPassword, verifyPassword } from "./password";
import { credentialsSchema, passwordSchema, roleSchema } from "./schemas";
import type { SafeUser } from "@/lib/types";

type Result = { success: boolean; error?: string };
const invalidLogin = { success: false, error: "Invalid username or password" };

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

export async function authenticate(
  username: string,
  password: string
): Promise<Result & { user?: SafeUser }> {
  const parsed = credentialsSchema.safeParse({ username, password });
  if (!parsed.success) return invalidLogin;
  const key = digest(parsed.data.username.toLowerCase());
  if (!(await reserveAttempt(key))) {
    return { success: false, error: "Too many sign-in attempts. Try again in 15 minutes." };
  }
  const account = await prisma.user.findUnique({ where: { username: parsed.data.username } });
  if (!(await verifyPassword(password, account?.passwordHash ?? "")) || !account)
    return invalidLogin;
  const upgraded = account.passwordHash.includes(":") ? await hashPassword(password) : null;
  const result = await prisma.$transaction(async (tx) => {
    // Recheck the credential after hashing so a concurrent reset wins.
    const user = await tx.user.findUnique({
      where: { id: account.id, passwordHash: account.passwordHash },
      select: userFields,
    });
    if (!user || !roleSchema.safeParse(user.role).success) return null;
    if (upgraded)
      await tx.user.update({ where: { id: user.id }, data: { passwordHash: upgraded } });
    await tx.loginAttempt.deleteMany({ where: { key } });
    return { user, token: await issueSession(tx, user.id) };
  });
  if (!result) return invalidLogin;
  await setSessionCookie(result.token);
  return { success: true, user: result.user };
}

export async function replacePassword(
  userId: string,
  password: string,
  currentHash?: string
): Promise<Result> {
  const parsed = passwordSchema.safeParse(password);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0].message };
  const passwordHash = await hashPassword(parsed.data);
  const result = await prisma.$transaction(async (tx) => {
    const { count } = await tx.user.updateMany({
      where: { id: userId, passwordHash: currentHash },
      data: { passwordHash },
    });
    if (!count) return null;
    await tx.apiToken.deleteMany({ where: { userId } });
    await tx.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { token: currentHash ? await issueSession(tx, userId) : null };
  });
  if (!result) return { success: false, error: "Account changed. Please try again." };
  if (result.token) await setSessionCookie(result.token);
  return { success: true };
}

export async function changeOwnPassword(
  userId: string,
  currentPassword: string,
  newPassword: string
) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (
    !credentialsSchema.safeParse({ username: user.username, password: currentPassword }).success ||
    !(await verifyPassword(currentPassword, user.passwordHash))
  ) {
    return { success: false, error: "Current password is incorrect" };
  }
  return replacePassword(user.id, newPassword, user.passwordHash);
}
