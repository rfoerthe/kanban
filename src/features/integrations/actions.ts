"use server";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { digest, requireAuth, requireRole } from "@/features/auth/session";
import { audit } from "@/features/boards/management";
import { titleSchema, idSchema } from "@/lib/validation";
import { prisma } from "@/lib/db/client";
import { day } from "@/features/reports/metrics";
import { destination, connections, deliver } from "./destinations";

export async function createToken(name: string, write: boolean, days: number) {
  const user = await requireAuth();
  const writable = z.boolean().parse(write);
  if (user.role === "VIEWER" && writable) throw new Error("Forbidden");
  const secret = "kan_" + randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + day * z.int().min(1).max(365).parse(days));
  await prisma.$transaction(async (tx) => {
    const token = await tx.apiToken.create({
      data: {
        userId: user.id,
        title: titleSchema.parse(name),
        writable,
        expiresAt,
        tokenHash: digest(secret),
      },
    });
    await audit(user, "TOKEN_CREATED", token.id, tx);
  });
  revalidatePath("/integrations");
  return secret;
}
export async function revokeToken(id: string) {
  const user = await requireAuth();
  await prisma.apiToken.delete({ where: { userId: user.id, id: idSchema.parse(id) } });
  await audit(user, "TOKEN_REVOKED", id);
  revalidatePath("/integrations");
}

export async function toggleIntegration(boardId: string, key: string, enabled: boolean) {
  const actor = await requireRole(["ADMIN"]);
  const data = { boardId: idSchema.parse(boardId), destination: destination.parse(key) };
  const active = z.boolean().parse(enabled);
  if (active && !connections().find((c) => c.key === key)?.configured)
    throw new Error("Destination unavailable");
  await prisma.$transaction(async (tx) => {
    if (active)
      await tx.integration.upsert({
        where: { boardId_destination: data },
        create: data,
        update: {},
      });
    else await tx.integration.deleteMany({ where: data });
    await audit(
      actor,
      active ? "INTEGRATION_ENABLED" : "INTEGRATION_DISABLED",
      boardId + " " + key,
      tx
    );
  });
  revalidatePath("/integrations");
}
export async function flushDeliveries() {
  const actor = await requireRole(["ADMIN"]);
  if (process.env.KANBAN_DELIVERIES !== "enabled") throw new Error("Delivery disabled");
  const result = await deliver(5);
  await audit(actor, "DELIVERIES", JSON.stringify(result));
  revalidatePath("/integrations");
  return result;
}

export async function createCalendarFeed() {
  const user = await requireAuth();
  const key = "cal_" + randomBytes(32).toString("hex");
  await prisma.$transaction(async (tx) => {
    const token = await tx.apiToken.create({
      data: {
        title: "iCal",
        userId: user.id,
        calendarOnly: true,
        writable: false,
        tokenHash: digest(key),
        expiresAt: new Date(Date.now() + 90 * day),
      },
    });
    await audit(user, "CALENDAR_CREATED", token.id, tx);
  });
  revalidatePath("/integrations");
  return key;
}
