import "server-only";
import { prisma } from "@/lib/db/client";
import type { Prisma } from "@/generated/prisma/client";
import type { BoardVisibility, SafeUser } from "@/lib/types";
import type { LabelInput } from "./schemas";
import { writableTask } from "./access";
import { labelFields } from "./projection";
import { record } from "./history";

export function labelScope(board?: { id: string; visibility: BoardVisibility }, adminOnly = false) {
  if (board?.visibility === "RESTRICTED") return "board:" + board.id;
  return adminOnly ? "admins" : "team";
}

// Attach the same names to the destination catalog. Other boards keep their
// existing labels, including the original display names and colors.
export async function moveLabels(
  tx: Prisma.TransactionClient,
  task: Prisma.TaskWhereInput,
  scope: string
) {
  const sources = await tx.label.findMany({
    where: { scope: { not: scope }, tasks: { some: { task } } },
  });
  for (const { id, name, nameKey, color } of sources) {
    const destination = await tx.label.upsert({
      where: { scope_nameKey: { scope, nameKey } },
      update: {},
      create: { scope, name, nameKey, color },
      select: { id: true },
    });
    await tx.taskLabel.updateMany({
      where: { labelId: id, task },
      data: { labelId: destination.id },
    });
  }
  if (sources.length) {
    await tx.label.deleteMany({
      where: { id: { in: sources.map((label) => label.id) }, tasks: { none: {} } },
    });
  }
}

export function attachLabel(user: SafeUser, taskId: string, version: number, input: LabelInput) {
  return prisma.$transaction(async (tx) => {
    const task = await writableTask(tx, user, taskId, version);
    const nameKey = input.name.toLowerCase();
    const scope = labelScope(task.column?.board, task.adminOnly);
    const label = await tx.label.upsert({
      where: { scope_nameKey: { scope, nameKey } },
      update: {},
      create: { ...input, nameKey, scope },
      select: labelFields,
    });
    if (task.labels.some((item) => item.label.id === label.id)) return label;
    await tx.taskLabel.create({ data: { taskId, labelId: label.id } });
    await tx.task.update({
      where: { id: taskId, version },
      data: { version: { increment: 1 }, updatedById: user.id },
    });
    await record(tx, user, taskId, [{ eventType: "LABEL_ADDED", newValue: label }]);
    return label;
  });
}

export function detachLabel(user: SafeUser, taskId: string, version: number, labelId: string) {
  return prisma.$transaction(async (tx) => {
    await writableTask(tx, user, taskId, version);
    const { label } = await tx.taskLabel.delete({
      where: { taskId_labelId: { taskId, labelId } },
      select: { label: { select: labelFields } },
    });
    await tx.task.update({
      where: { id: taskId, version },
      data: { version: { increment: 1 }, updatedById: user.id },
    });
    await record(tx, user, taskId, [{ eventType: "LABEL_REMOVED", oldValue: label }]);
    await tx.label.deleteMany({ where: { id: labelId, tasks: { none: {} } } });
  });
}
