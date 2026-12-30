import "server-only";
import { prisma } from "@/lib/db/client";
import { requireRole, userFields } from "@/features/auth/session";
import { appOrigin } from "@/features/auth/origin";

export async function administration(page: number) {
  await requireRole(["ADMIN"]);
  const [teams, users, invites, log, count] = await prisma.$transaction([
    prisma.team.findMany({ include: { members: true, boards: true }, orderBy: { title: "asc" } }),
    prisma.user.findMany({ select: userFields, orderBy: { username: "asc" } }),
    prisma.invitation.findMany({
      where: { expiresAt: { gt: new Date() } },
      select: { id: true, email: true, role: true, boardId: true, expiresAt: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.audit.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 50,
      skip: (page - 1) * 50,
    }),
    prisma.audit.count(),
  ]);
  const mail = !!(appOrigin() && process.env.RESEND_API_KEY && process.env.KANBAN_MAIL_FROM);
  return { teams, users, invites, log, page, count, mail };
}
export type Administration = Awaited<ReturnType<typeof administration>>;
