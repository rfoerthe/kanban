import "server-only";
import { requireRole } from "@/features/auth/session";
import { idSchema } from "@/lib/validation";
import { prisma } from "@/lib/db/client";
import type { SafeUser } from "@/lib/types";
import type { Prisma } from "@/generated/prisma/client";

export async function manager(id: string, column = false) {
  const user = await requireRole(["ADMIN", "USER"]);
  idSchema.parse(id);
  await assertManagement(prisma, user, id, column);
  return user;
}

export async function assertManagement(
  db: Prisma.TransactionClient,
  user: SafeUser,
  id: string,
  column = false
) {
  if (
    user.role !== "ADMIN" &&
    !(await db.board.findFirst({
      where: {
        ...(column ? { columns: { some: { id } } } : { id }),
        members: { some: { userId: user.id, role: "MANAGER" } },
      },
      select: { id: true },
    }))
  )
    throw new Error("Forbidden");
}

export async function audit(
  actor: Pick<SafeUser, "username">,
  action: string,
  target: string,
  db: Prisma.TransactionClient = prisma
) {
  await db.audit.create({ data: { actor: actor.username, action, target } });
}
