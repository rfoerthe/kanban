"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/features/auth/session";
import { idSchema, titleSchema, positionSchema } from "@/lib/validation";
import type { ColumnCategory } from "@/lib/types";
import { columnSchema } from "./schemas";
import * as service from "./service";

export async function createBoard(title: string) {
  await requireRole(["ADMIN"]);
  const board = await service.addBoard(titleSchema.parse(title));
  revalidatePath("/(workspace)", "layout");
  return board;
}

export async function updateBoard(boardId: string, title: string) {
  await requireRole(["ADMIN"]);
  const board = await service.renameBoard(idSchema.parse(boardId), titleSchema.parse(title));
  revalidatePath("/(workspace)", "layout");
  return board;
}

export async function deleteBoard(boardId: string) {
  const user = await requireRole(["ADMIN"]);
  await service.removeBoard(user, idSchema.parse(boardId));
  revalidatePath("/(workspace)", "layout");
}

export async function createColumn(boardId: string, title: string, category: ColumnCategory = "TODO") {
  await requireRole(["ADMIN"]);
  const column = await service.addColumn(idSchema.parse(boardId), columnSchema.parse({ title, category }));
  revalidatePath("/(workspace)", "layout");
  return column;
}

export async function updateColumn(columnId: string, title: string, category: ColumnCategory) {
  const user = await requireRole(["ADMIN"]);
  const column = await service.editColumn(user, idSchema.parse(columnId), columnSchema.parse({ title, category }));
  revalidatePath("/(workspace)", "layout");
  return column;
}

export async function deleteColumn(columnId: string) {
  await requireRole(["ADMIN"]);
  await service.removeColumn(idSchema.parse(columnId));
  revalidatePath("/(workspace)", "layout");
}

export async function reorderColumns(columnId: string, newPosition: number) {
  await requireRole(["ADMIN"]);
  await service.moveColumn(idSchema.parse(columnId), positionSchema.parse(newPosition));
  revalidatePath("/(workspace)", "layout");
}
