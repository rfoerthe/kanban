import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { SafeUser } from "@/lib/types";

export function teamMembership(userId: string) {
  return { team: { members: { some: { userId } } } };
}

export function visibleBoards(user: SafeUser): Prisma.BoardWhereInput {
  if (user.role === "ADMIN") return {};
  return {
    OR: [
      { visibility: "TEAM" },
      { teams: { some: teamMembership(user.id) } },
      { members: { some: { userId: user.id } } },
    ],
  };
}

export function editableBoards(user: SafeUser): Prisma.BoardWhereInput {
  if (user.role === "ADMIN") return {};
  if (user.role === "VIEWER") return { id: { in: [] } };
  return {
    OR: [
      { visibility: "TEAM", members: { none: { userId: user.id, role: "VIEWER" } } },
      { members: { some: { userId: user.id, role: { in: ["EDITOR", "MANAGER"] } } } },
      {
        members: { none: { userId: user.id } },
        teams: { some: { ...teamMembership(user.id), role: "EDITOR" } },
      },
    ],
  };
}

export function visibleTasks(user: SafeUser): Prisma.TaskWhereInput {
  if (user.role === "ADMIN") return {};
  return {
    adminOnly: false,
    OR: [{ columnId: null }, { column: { board: visibleBoards(user) } }],
  };
}

export function editableTasks(user: SafeUser): Prisma.TaskWhereInput {
  if (user.role === "ADMIN") return {};
  if (user.role === "VIEWER") return { id: { in: [] } };
  return {
    adminOnly: false,
    OR: [{ columnId: null }, { column: { board: editableBoards(user) } }],
  };
}

// A restricted board can only assign work to users who can see it.
export function eligibleAssignees(boardId: string): Prisma.UserWhereInput {
  return {
    OR: [
      { role: "ADMIN" },
      { boardMemberships: { some: { boardId } } },
      { teams: { some: { team: { boards: { some: { boardId } } } } } },
    ],
  };
}
