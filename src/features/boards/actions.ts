"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/features/auth/session";
import { idSchema, titleSchema, positionSchema } from "@/lib/validation";
import type { BoardVisibility, ColumnCategory } from "@/lib/types";
import {
  accessSchema,
  columnSchema,
  visibilitySchema,
  flowSchema,
  policySchema,
  type Policy,
  type BoardFlow,
  type AccessInput,
} from "./schemas";
import { changeAccess, readAccess } from "./members";
import { prisma } from "@/lib/db/client";
import { assertManagement, audit, manager } from "./management";
import * as service from "./service";

function refresh() {
  revalidatePath("/(workspace)", "layout");
}

export async function createBoard(
  title: string,
  visibility: BoardVisibility = "TEAM",
  language: "de" | "en" = "en"
) {
  const user = await requireRole(["ADMIN"]);
  const board = await service.addBoard(
    user,
    titleSchema.parse(title),
    visibilitySchema.parse(visibility),
    language === "de"
  );
  refresh();
  return board;
}

export async function updateBoard(boardId: string, title: string) {
  const user = await manager(boardId);
  const board = await service.renameBoard(user, boardId, titleSchema.parse(title));
  refresh();
  return board;
}

export async function updateFlow(boardId: string, settings: BoardFlow) {
  const user = await manager(boardId);
  const data = flowSchema.parse(settings);
  await prisma.$transaction(async (tx) => {
    await assertManagement(tx, user, boardId);
    const selected = new Set(data.wipGroups?.flatMap((group) => group.columns));
    if (
      selected.size &&
      (await tx.column.count({ where: { boardId, id: { in: [...selected] } } })) !== selected.size
    )
      throw new Error("Invalid WIP group");
    await tx.board.update({ where: { id: boardId }, data });
    await audit(user, "WORKFLOW_UPDATED", boardId, tx);
  });
  refresh();
}

export async function deleteBoard(boardId: string) {
  const user = await requireRole(["ADMIN"]);
  await service.removeBoard(user, idSchema.parse(boardId));
  refresh();
}

export async function createColumn(
  boardId: string,
  title: string,
  category: ColumnCategory = "TODO",
  policy?: Policy
) {
  const user = await manager(boardId);
  const column = await service.addColumn(
    user,
    boardId,
    columnSchema.parse({ title, category, ...policySchema.optional().parse(policy) })
  );
  refresh();
  return column;
}

export async function updateColumn(
  columnId: string,
  title: string,
  category: ColumnCategory,
  policy?: Policy
) {
  const user = await manager(columnId, true);
  const column = await service.editColumn(
    user,
    columnId,
    columnSchema.parse({ title, category, ...policySchema.optional().parse(policy) })
  );
  refresh();
  return column;
}

export async function deleteColumn(columnId: string) {
  const user = await manager(columnId, true);
  await service.removeColumn(user, columnId);
  refresh();
}

export async function reorderColumns(columnId: string, newPosition: number) {
  const user = await manager(columnId, true);
  await service.moveColumn(user, columnId, positionSchema.parse(newPosition));
  refresh();
}

export async function getBoardAccess(id: string) {
  await manager(id);
  return readAccess(id);
}

export async function updateBoardAccess(id: string, input: AccessInput) {
  const user = await manager(id);
  await changeAccess(user, id, accessSchema.parse(input));
  refresh();
}
