import "server-only";
import type { Prisma, TaskEventType } from "@/generated/prisma/client";
import type { SafeUser } from "@/lib/types";
import type { taskInclude } from "./projection";

type Snapshot = Prisma.TaskGetPayload<{ include: typeof taskInclude }>;
type Event = {
  eventType: TaskEventType;
  oldValue?: Prisma.InputJsonValue | null;
  newValue?: Prisma.InputJsonValue | null;
};

export function placement(task: Pick<Snapshot, "column" | "position">) {
  if (!task.column) return null;
  const { id, title, board } = task.column;
  return { boardId: board.id, board: board.title, columnId: id, column: title, position: task.position };
}

export function changes(previous: Snapshot | null, task: Snapshot): Event[] {
  const events: Event[] = [];
  if (!previous) {
    events.push({ eventType: "CREATED", newValue: { title: task.title, status: task.status, priority: task.priority } });
  } else {
    const fields = {
      title: "TITLE_CHANGED", description: "DESCRIPTION_CHANGED",
      priority: "PRIORITY_CHANGED", status: "STATUS_CHANGED",
    } as const;
    for (const field of Object.keys(fields) as (keyof typeof fields)[]) {
      if (previous[field] !== task[field]) {
        events.push({ eventType: fields[field], oldValue: previous[field], newValue: task[field] });
      }
    }
    const before = previous.dueDate?.toISOString().slice(0, 10);
    const after = task.dueDate?.toISOString().slice(0, 10);
    if (before !== after) events.push({ eventType: "DUE_DATE_CHANGED", oldValue: before, newValue: after });
  }
  if ((previous?.assigneeId ?? null) !== task.assigneeId) {
    const person = (u: Snapshot["assignee"]) => u && { id: u.id, username: u.username };
    events.push({
      eventType: "ASSIGNEE_CHANGED", oldValue: person(previous?.assignee ?? null), newValue: person(task.assignee),
    });
  }
  return events;
}

export async function recordMany(
  tx: Prisma.TransactionClient,
  user: SafeUser,
  events: (Event & { taskId: string })[],
) {
  if (!events.length) return;
  await tx.taskHistory.createMany({
    data: events.map(({ taskId, eventType, oldValue, newValue }) => ({
      taskId, actorId: user.id, actorName: user.username, eventType,
      oldValue: oldValue ?? undefined, newValue: newValue ?? undefined,
    })),
  });
}

export function record(tx: Prisma.TransactionClient, user: SafeUser, taskId: string, events: Event[]) {
  return recordMany(tx, user, events.map((event) => ({ ...event, taskId })));
}
