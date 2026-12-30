"use server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/features/auth/session";
import { idSchema, titleSchema } from "@/lib/validation";
import { prisma } from "@/lib/db/client";
import { audit } from "./management";
import { layoutFor, createLayout } from "./transfer";
import { visibilitySchema } from "./schemas";
import type { BoardVisibility } from "@/lib/types";

export async function saveBoardTemplate(id: string, title: string) {
  const actor = await requireRole(["ADMIN"]);
  const config = await layoutFor(idSchema.parse(id));
  const template = await prisma.boardTemplate.create({
    data: { title: titleSchema.parse(title), config },
  });
  await audit(actor, "TEMPLATE_CREATED", id);
  revalidatePath("/boards");
  return template.id;
}

export async function removeBoardTemplate(id: string) {
  const actor = await requireRole(["ADMIN"]);
  await prisma.boardTemplate.delete({ where: { id: idSchema.parse(id) } });
  await audit(actor, "TEMPLATE_REMOVED", id);
  revalidatePath("/boards");
}

export async function applyBoardTemplate(id: string, title: string, visibility: BoardVisibility) {
  const actor = await requireRole(["ADMIN"]);
  const board = await prisma.$transaction(async (tx) => {
    const template = await tx.boardTemplate.findUniqueOrThrow({
      where: { id: idSchema.parse(id) },
    });
    const result = await createLayout(
      tx,
      template.config,
      titleSchema.parse(title),
      visibilitySchema.parse(visibility)
    );
    await audit(actor, "TEMPLATE_APPLIED", result.board.id, tx);
    return result.board;
  });
  revalidatePath("/(workspace)", "layout");
  return board;
}
