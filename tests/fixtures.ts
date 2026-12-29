import { prisma } from "@/lib/prisma";
import { issueSession, setSessionCookie } from "@/lib/auth";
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
