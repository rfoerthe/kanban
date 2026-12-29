import { prisma } from "@/lib/db/client";
import { issueSession, setSessionCookie } from "@/features/auth/session";
import type { UserRole } from "@/lib/types";

export function user(username: string, role: UserRole = "USER", passwordHash = "disabled") {
  return prisma.user.create({
    data: { username, firstName: username, lastName: "Tester", role, passwordHash },
  });
}

export async function signIn(account: { id: string }) {
  const token = await prisma.$transaction((tx) => issueSession(tx, account.id));
  await setSessionCookie(token);
  return token;
}
