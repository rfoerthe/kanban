"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/features/auth/session";
import { prisma } from "@/lib/db/client";
import { assertManagement, manager, audit } from "@/features/boards/management";
import { eligibleAssignees } from "@/features/boards/access";
import { idSchema } from "@/lib/validation";
import { ruleSchema, type Rule } from "./schemas";
import { maintain } from "./jobs";

export async function addRule(boardId: string, input: Rule) {
  const actor = await manager(boardId);
  const rule = ruleSchema.parse(input);
  await prisma.$transaction(async (tx) => {
    await assertManagement(tx, actor, boardId);
    const board = await tx.board.findUniqueOrThrow({ where: { id: boardId } });
    if (rule.columnId) await tx.column.findFirstOrThrow({ where: { id: rule.columnId, boardId } });
    if (rule.action === "ASSIGN")
      await tx.user.findFirstOrThrow({
        where: {
          id: rule.value,
          ...(board.visibility === "RESTRICTED" ? eligibleAssignees(boardId) : {}),
        },
        select: { id: true },
      });
    await tx.automation.create({ data: { ...rule, boardId } });
    await audit(actor, "RULE_CREATED", boardId, tx);
  });
  revalidatePath("/automation");
}

export async function changeRule(
  boardId: string,
  id: string,
  mode: "enable" | "disable" | "delete"
) {
  const actor = await manager(boardId);
  const where = { id: idSchema.parse(id), boardId };
  const action = z.enum(["enable", "disable", "delete"]).parse(mode);
  await prisma.$transaction(async (tx) => {
    await assertManagement(tx, actor, boardId);
    if (action === "delete") await tx.automation.delete({ where });
    else await tx.automation.update({ where, data: { enabled: action === "enable" } });
    await audit(actor, "RULE_" + action.toUpperCase(), id, tx);
  });
  revalidatePath("/automation");
}

export async function runMaintenance() {
  const user = await requireRole(["ADMIN"]);
  const result = await maintain();
  await audit(user, "MAINTENANCE", JSON.stringify(result));
  revalidatePath("/(workspace)", "layout");
  return result;
}
