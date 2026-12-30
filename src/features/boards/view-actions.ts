"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireAuth } from "@/features/auth/session";
import { prisma } from "@/lib/db/client";
import { idSchema, titleSchema } from "@/lib/validation";
import { visibleBoards, editableBoards } from "./access";
import { viewSchema, type View } from "./views";

export async function saveView(boardId: string, title: string, filters: View, shared: boolean) {
  const user = await requireAuth();
  const value = z.boolean().parse(shared);
  await prisma.$transaction(async (tx) => {
    await tx.board.findFirstOrThrow({
      where: {
        id: idSchema.parse(boardId),
        ...(value ? editableBoards(user) : visibleBoards(user)),
      },
    });
    await tx.savedView.create({
      data: {
        boardId,
        userId: user.id,
        shared: value,
        title: titleSchema.parse(title),
        filters: viewSchema.parse(filters),
      },
    });
  });
  revalidatePath("/(workspace)", "layout");
}
export async function removeView(id: string) {
  const user = await requireAuth();
  await prisma.savedView.delete({
    where: {
      id: idSchema.parse(id),
      ...(user.role === "ADMIN" ? {} : { userId: user.id }),
      board: visibleBoards(user),
    },
  });
  revalidatePath("/(workspace)", "layout");
}
export async function changeFavorite(id: string, on: boolean) {
  const user = await requireAuth();
  const key = { userId: user.id, boardId: idSchema.parse(id) };
  await prisma.$transaction(async (tx) => {
    await tx.board.findFirstOrThrow({ where: { id, ...visibleBoards(user) } });
    if (z.boolean().parse(on))
      await tx.favorite.upsert({ where: { userId_boardId: key }, update: {}, create: key });
    else await tx.favorite.deleteMany({ where: key });
  });
  revalidatePath("/(workspace)", "layout");
}
