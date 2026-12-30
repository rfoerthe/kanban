import "server-only";
import type { Prisma, TaskEventType } from "@/generated/prisma/client";
import { eligibleAssignees } from "@/features/boards/access";
import type { SafeUser } from "@/lib/types";

type Event = { taskId: string; eventType: TaskEventType; mentionText?: string };
// Delivery and in-app notices are durable with the event. Readers re-check current visibility.
export async function distribute(tx: Prisma.TransactionClient, actor: SafeUser, events: Event[]) {
  const byTask = new Map<string, TaskEventType>();
  for (const e of events)
    if (!byTask.has(e.taskId) || e.eventType === "ASSIGNEE_CHANGED")
      byTask.set(e.taskId, e.eventType);
  if (!byTask.size) return;
  const tasks = await tx.task.findMany({
    where: { id: { in: [...byTask.keys()] } },
    select: {
      id: true,
      adminOnly: true,
      assigneeId: true,
      people: { select: { userId: true } },
      column: {
        select: {
          board: {
            select: {
              id: true,
              visibility: true,
              integrations: { select: { id: true, destination: true } },
            },
          },
        },
      },
    },
  });
  const notices: Prisma.NoticeCreateManyInput[] = [];
  const deliveries: Prisma.DeliveryCreateManyInput[] = [];
  for (const task of tasks) {
    const kind = byTask.get(task.id)!;
    const receivers = new Set(task.people.map(({ userId }) => userId));
    if (task.assigneeId) receivers.add(task.assigneeId);
    const text = events.find((e) => e.taskId === task.id && e.mentionText)?.mentionText;
    const board = task.column?.board;
    const scope = task.adminOnly
      ? { role: "ADMIN" as const }
      : board?.visibility === "RESTRICTED"
        ? eligibleAssignees(board.id)
        : {};
    const mentioned = text ? await mentionIds(tx, text, scope) : new Set<string>();
    for (const id of mentioned) receivers.add(id);
    receivers.delete(actor.id);
    for (const userId of receivers)
      notices.push({
        userId,
        kind: mentioned.has(userId) ? "MENTION" : kind,
        actor: actor.username,
        taskId: task.id,
      });
    for (const target of task.column?.board.integrations ?? []) {
      const created = events.some((e) => e.taskId === task.id && e.eventType === "CREATED");
      if ((target.destination === "GITHUB" || target.destination === "GITLAB") && !created)
        continue;
      deliveries.push({
        integrationId: target.id,
        kind: created ? "CREATED" : kind,
        taskId: task.id,
        nextAttempt: new Date(),
      });
    }
  }
  if (notices.length) await tx.notice.createMany({ data: notices });
  if (deliveries.length) await tx.delivery.createMany({ data: deliveries });
}

async function mentionIds(
  tx: Prisma.TransactionClient,
  body: string,
  scope: Prisma.UserWhereInput
) {
  const usernames = Array.from(
    body.matchAll(/(?:^|\s)@(?:\[([^\]\r\n]{1,128})\]|([\p{L}\p{N}_.-]{1,128}))/gu),
    (m) => m[1] ?? m[2].replace(/\.$/, "")
  ).slice(0, 50);
  if (!usernames.length) return new Set<string>();
  const matches = await tx.user.findMany({
    where: { username: { in: usernames }, ...scope },
    select: { id: true },
  });
  return new Set(matches.map((u) => u.id));
}
