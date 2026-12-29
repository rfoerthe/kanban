"use server";

import { prisma } from "@/lib/db/client";
import { requireAuth } from "@/features/auth/session";
import { idSchema } from "@/lib/validation";
import { columns } from "./projection";

export async function getBoards() {
  await requireAuth();
  return prisma.board.findMany({ orderBy: { createdAt: "desc" }, include: { columns } });
}

export async function getBoard(boardId: string) {
  await requireAuth();
  return prisma.board.findUnique({ where: { id: idSchema.parse(boardId) }, include: { columns } });
}

export async function getBoardSummaries() {
  await requireAuth();
  return prisma.board.findMany({ select: { id: true, title: true }, orderBy: { title: "asc" } });
}
