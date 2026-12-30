import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { BacklogTask, SafeUser } from "@/lib/types";
import { createInside } from "./service";
import { taskInclude } from "./projection";
import { customFields } from "./tools-schema";

export async function copyInside(
  tx: Prisma.TransactionClient,
  user: SafeUser,
  source: BacklogTask,
  title: string,
  when?: Date,
  columnId = source.columnId
) {
  const copy = await createInside(
    tx,
    user,
    columnId,
    {
      title,
      description: source.description,
      priority: source.priority,
      assigneeId: source.assigneeId,
      dueDate: (when ?? source.dueDate)?.toISOString().slice(0, 10) ?? null,
    },
    source.adminOnly
  );
  if (source.checklist.length)
    await tx.checklistItem.createMany({
      data: source.checklist.map((item) => ({ title: item.title, taskId: copy.id })),
    });
  const labels = source.labels.filter(
    (item) => !copy.labels.some((c) => c.label.id === item.label.id)
  );
  if (labels.length)
    await tx.taskLabel.createMany({
      data: labels.map(({ label }) => ({ taskId: copy.id, labelId: label.id })),
    });
  return tx.task.update({
    where: { id: copy.id },
    data: {
      project: source.project,
      estimate: source.estimate,
      fields: customFields.parse(source.fields ?? []),
      plannedAt: when ? null : source.plannedAt,
    },
    include: taskInclude,
  });
}
