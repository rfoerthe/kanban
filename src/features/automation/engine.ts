import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { SafeUser, BacklogTask } from "@/lib/types";
import { eligibleAssignees } from "@/features/boards/access";
import { taskInclude } from "@/features/tasks/projection";
import { labelScope } from "@/features/tasks/labels";
import { record } from "@/features/tasks/history";
import { labelSchema, prioritySchema } from "@/features/tasks/schemas";

// One deterministic pass per trigger. Rules share the triggering mutation's version and transaction.
export async function applyRules(
  tx: Prisma.TransactionClient,
  task: BacklogTask,
  actor: SafeUser,
  trigger: string
) {
  const board = task.column?.board;
  if (!board) return task;
  const rules = await tx.automation.findMany({
    where: { boardId: board.id, enabled: true, trigger },
    orderBy: { id: "asc" },
  });
  const applied: string[] = [];
  const data: Prisma.TaskUncheckedUpdateInput = {};
  for (const rule of rules) {
    if (
      (rule.columnId && rule.columnId !== task.columnId) ||
      (rule.priority && rule.priority !== task.priority)
    )
      continue;
    const { action, value } = rule;
    if (action === "PRIORITY") data.priority = prioritySchema.parse(value);
    else if (action === "ASSIGN") {
      const match = await tx.user.findFirst({
        where: {
          id: value,
          ...(board.visibility === "RESTRICTED" ? eligibleAssignees(board.id) : {}),
        },
        select: { id: true },
      });
      if (!match) continue;
      await tx.taskPerson.deleteMany({
        where: { taskId: task.id, userId: match.id, kind: "ASSIGNEE" },
      });
      data.assigneeId = match.id;
    } else if (action === "DUE") {
      const date = new Date();
      date.setUTCHours(0, 0, 0, 0);
      date.setUTCDate(date.getUTCDate() + Number(value));
      data.dueDate = date;
    } else if (action === "LABEL") {
      const { name } = labelSchema.parse({ name: value, color: "BLUE" });
      const key = { nameKey: name.toLowerCase(), scope: labelScope(board) };
      const label = await tx.label.upsert({
        where: { scope_nameKey: key },
        create: { ...key, name, color: "BLUE" },
        update: {},
      });
      const rel = { taskId: task.id, labelId: label.id };
      await tx.taskLabel.upsert({ where: { taskId_labelId: rel }, create: rel, update: {} });
    } else continue;
    applied.push(action);
  }
  if (!applied.length) return task;
  await record(tx, actor, task.id, [{ eventType: "AUTOMATED", newValue: applied.join(", ") }]);
  return tx.task.update({ where: { id: task.id }, data, include: taskInclude });
}
