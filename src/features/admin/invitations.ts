"use server";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db/client";
import { idSchema } from "@/lib/validation";
import {
  requireRole,
  getSession,
  digest,
  issueSession,
  setSessionCookie,
} from "@/features/auth/session";
import { appOrigin } from "@/features/auth/origin";
import { createUserSchema } from "@/features/users/schemas";
import { audit } from "@/features/boards/management";
import { hashPassword } from "@/features/auth/password";

const invitationSchema = z.strictObject({
  boardId: idSchema,
  email: z.email().max(254),
  role: z.enum(["VIEWER", "EDITOR"]),
});
export async function invite(input: z.infer<typeof invitationSchema>, send: boolean) {
  const actor = await requireRole(["ADMIN"]);
  const data = invitationSchema.parse(input);
  const email = z.boolean().parse(send);
  const origin = appOrigin();
  if (email && (!origin || !process.env.RESEND_API_KEY || !process.env.KANBAN_MAIL_FROM))
    throw new Error("Mail is not configured");
  const token = randomBytes(32).toString("hex");
  const record = await prisma.invitation.create({
    data: { ...data, tokenHash: digest(token), expiresAt: new Date(Date.now() + 7 * 86400000) },
    include: { board: { select: { title: true } } },
  });
  const link = "/invite#" + token;
  if (email) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + process.env.RESEND_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: process.env.KANBAN_MAIL_FROM,
          to: [data.email],
          subject: "Kanban board invitation",
          text:
            "Invitation to " +
            record.board.title +
            "\n\n" +
            origin +
            link +
            "\n\nThis link is valid for seven days.",
        }),
        signal: AbortSignal.timeout(6000),
        redirect: "error",
      });
      await res.body?.cancel();
      if (!res.ok) throw new Error("Delivery failed");
    } catch {
      await prisma.invitation.deleteMany({ where: { id: record.id } });
      throw new Error("Could not send invitation");
    }
  }
  await audit(actor, email ? "INVITE_SENT" : "INVITE_CREATED", record.id);
  revalidatePath("/admin/workspace");
  return email ? null : link;
}

export async function revokeInvite(id: string) {
  const actor = await requireRole(["ADMIN"]);
  await prisma.invitation.delete({ where: { id: idSchema.parse(id) } });
  await audit(actor, "INVITE_REVOKED", id);
  revalidatePath("/admin/workspace");
}

type Account = { firstName: string; lastName: string; username: string; password: string };
export async function acceptInvite(token: string, account?: Account) {
  const tokenHash = digest(
    z
      .string()
      .regex(/^[0-9a-f]{64}$/)
      .parse(token)
  );
  const current = await getSession();
  const where = { tokenHash, expiresAt: { gt: new Date() } };
  const invite = await prisma.invitation.findUniqueOrThrow({ where });
  const parsed = current
    ? null
    : createUserSchema.parse({ ...account, role: invite.role === "VIEWER" ? "VIEWER" : "USER" });
  const passwordHash = parsed ? await hashPassword(parsed.password) : null;
  const result = await prisma.$transaction(async (tx) => {
    const used = await tx.invitation.delete({
      where: { tokenHash, expiresAt: { gt: new Date() } },
    });
    const user =
      current ??
      (await tx.user.create({
        data: {
          username: parsed!.username,
          firstName: parsed!.firstName,
          lastName: parsed!.lastName,
          role: parsed!.role,
          passwordHash: passwordHash!,
        },
      }));
    const key = { boardId: used.boardId, userId: user.id };
    if (user.role !== "ADMIN") {
      const role = user.role === "VIEWER" ? "VIEWER" : used.role;
      const existing = await tx.boardMember.findUnique({ where: { boardId_userId: key } });
      if (!existing) await tx.boardMember.create({ data: { ...key, role } });
      else if (existing.role === "VIEWER" && role === "EDITOR")
        await tx.boardMember.update({ where: { boardId_userId: key }, data: { role } });
      await tx.board.update({
        where: { id: used.boardId },
        data: { accessVersion: { increment: 1 } },
      });
    }
    await audit(user, "INVITATION_ACCEPTED", used.boardId, tx);
    return { boardId: used.boardId, session: current ? null : await issueSession(tx, user.id) };
  });
  if (result.session) await setSessionCookie(result.session);
  revalidatePath("/(workspace)", "layout");
  return result.boardId;
}

export async function joinBoard(token: string, account?: Account) {
  try {
    return await acceptInvite(token, account);
  } catch (error) {
    if (
      error instanceof z.ZodError ||
      (error instanceof Prisma.PrismaClientKnownRequestError &&
        ["P2025", "P2002"].includes(error.code))
    )
      return null;
    throw error;
  }
}
