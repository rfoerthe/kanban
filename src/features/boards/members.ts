import "server-only";
import { prisma } from "@/lib/db/client";
import type { Prisma } from "@/generated/prisma/client";
import type { SafeUser } from "@/lib/types";
import { labelScope, moveLabels } from "@/features/tasks/labels";
import { clearAssignments } from "@/features/tasks/assignments";
import { audit } from "./management";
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
    if (user.role !== "ADMIN") {
      const existing = await tx.board.findFirstOrThrow({
        where: { id: boardId, members: { some: { userId: user.id, role: "MANAGER" } } },
        include: { members: { where: { role: "MANAGER" } } },
      });
      const managers = members.filter((m) => m.role === "MANAGER");
      if (
        existing.visibility !== visibility ||
        existing.members.length !== managers.length ||
        existing.members.some((m) => !managers.some((n) => n.userId === m.userId))
      )
        throw new Error("Forbidden");
    }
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
          (m) => !roles.has(m.userId) || (m.role !== "VIEWER" && roles.get(m.userId) !== "USER")
        )
      ) {
        throw new Error("Invalid board member or role");
      }
      await tx.boardMember.createMany({ data: members.map((m) => ({ ...m, boardId })) });
    }
    await moveLabels(tx, { column: { boardId } }, labelScope({ id: boardId, visibility }));
    if (visibility === "RESTRICTED") await clearInvalidPeople(tx, user, boardId);
    await audit(user, "BOARD_ACCESS_UPDATED", boardId, tx);
  });
}

export async function clearInvalidPeople(
  tx: Prisma.TransactionClient,
  user: SafeUser,
  boardId: string
) {
  const where = {
    column: { boardId },
    assignee: { is: { NOT: eligibleAssignees(boardId) } },
  };
  await clearAssignments(tx, user, where);
  await tx.taskPerson.deleteMany({
    where: { task: { column: { boardId } }, user: { is: { NOT: eligibleAssignees(boardId) } } },
  });
  await tx.notice.deleteMany({
    where: { task: { column: { boardId } }, user: { is: { NOT: eligibleAssignees(boardId) } } },
  });
}
