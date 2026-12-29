import "server-only";
import { prisma } from "@/lib/db/client";
import type { SafeUser } from "@/lib/types";
import { labelScope, moveLabels } from "@/features/tasks/labels";
import { clearAssignments } from "@/features/tasks/assignments";
import { eligibleAssignees } from "./access";
import type { AccessInput } from "./schemas";

export function readAccess(id: string) {
  return prisma.$transaction(async (tx) => {
    const board = await tx.board.findUniqueOrThrow({
      where: { id },
      select: {
        visibility: true,
        accessVersion: true,
        members: { select: { userId: true, role: true } },
      },
    });
    const accounts = await tx.user.findMany({
      where: { role: { not: "ADMIN" } },
      select: { id: true, username: true, firstName: true, lastName: true, role: true },
      orderBy: { username: "asc" },
    });
    return { ...board, accounts };
  });
}

export function changeAccess(user: SafeUser, boardId: string, input: AccessInput) {
  return prisma.$transaction(async (tx) => {
    const { visibility, members, version } = input;
    await tx.board.update({
      where: { id: boardId, accessVersion: version },
      data: { visibility, accessVersion: { increment: 1 } },
    });
    await tx.boardMember.deleteMany({ where: { boardId } });
    if (members.length) {
      const accounts = await tx.user.findMany({
        where: { id: { in: members.map((m) => m.userId) }, role: { not: "ADMIN" } },
        select: { id: true, role: true },
      });
      const roles = new Map(accounts.map((account) => [account.id, account.role]));
      if (
        members.some(
          (m) => !roles.has(m.userId) || (m.role === "EDITOR" && roles.get(m.userId) !== "USER")
        )
      ) {
        throw new Error("Invalid board member or role");
      }
      await tx.boardMember.createMany({ data: members.map((m) => ({ ...m, boardId })) });
    }
    await moveLabels(tx, { column: { boardId } }, labelScope({ id: boardId, visibility }));
    if (visibility !== "RESTRICTED") return;
    const where = {
      column: { boardId },
      assignee: { is: { NOT: eligibleAssignees(boardId) } },
    };
    await clearAssignments(tx, user, where);
  });
}
