"use server";

import { prisma } from "@/lib/db/client";
import { requireAuth, requireRole, userFields } from "@/features/auth/session";
import { editableBoards, eligibleAssignees } from "@/features/boards/access";
import { idSchema } from "@/lib/validation";
import { assigneeFields } from "./projection";
import type { SafeUser } from "@/lib/types";

export async function getUsers(): Promise<SafeUser[]> {
  await requireRole(["ADMIN"]);
  return prisma.user.findMany({ select: userFields, orderBy: { createdAt: "asc" } });
}

export async function getAssignableUsers(columnId?: string | null, adminOnly = false) {
  const user = await requireAuth();
  if (
    typeof adminOnly !== "boolean" ||
    (adminOnly && user.role !== "ADMIN") ||
    user.role === "VIEWER"
  )
    throw new Error("Forbidden");
  const column =
    columnId == null
      ? null
      : await prisma.column.findFirstOrThrow({
          where: { id: idSchema.parse(columnId), board: editableBoards(user) },
          select: { board: { select: { id: true, visibility: true } } },
        });
  return prisma.user.findMany({
    where: adminOnly
      ? { role: "ADMIN" }
      : column?.board.visibility === "RESTRICTED"
        ? eligibleAssignees(column.board.id)
        : {},
    select: assigneeFields,
    orderBy: [{ firstName: "asc" }, { id: "asc" }],
  });
}
