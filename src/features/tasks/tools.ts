import "server-only";
import { prisma } from "@/lib/db/client";
import type { Prisma, TaskEventType } from "@/generated/prisma/client";
import type { SafeUser } from "@/lib/types";
import { eligibleAssignees, visibleTasks } from "@/features/boards/access";
import { writableTask } from "./access";
import { applyRules } from "@/features/automation/engine";
import { changes, record } from "./history";
import { closeBlock, visit } from "./flow";
import { taskInclude } from "./projection";
import type { TaskTool } from "./tools-schema";

type Tx = Prisma.TransactionClient;

async function link(
  tx: Tx,
  actor: SafeUser,
  task: Awaited<ReturnType<typeof writableTask>>,
  tool: Extract<TaskTool, { type: "link" }>
) {
  const { kind, targetId, remove } = tool;
  const taskId = task.id;
  const target = remove
    ? await tx.task.findFirstOrThrow({
        where: { id: targetId, ...visibleTasks(actor) },
        select: { adminOnly: true, column: { select: { board: { select: { id: true } } } } },
      })
    : await writableTask(tx, actor, targetId);
  if (
    taskId === targetId ||
    task.column?.board.id !== target.column?.board.id ||
    task.adminOnly !== target.adminOnly
  )
    throw new Error("Choose another task on this board.");
  const data = { taskId, targetId, kind };
  if (remove) return tx.taskLink.delete({ where: { taskId_targetId_kind: data } });
  // A parent depends on its children. Treat both relations as directed prerequisites.
  const origin = kind === "PARENT" ? targetId : taskId;
  const dependency = kind === "PARENT" ? taskId : targetId;
  const cycles = await tx.$queryRaw<{ id: string }[]>`
  WITH RECURSIVE needed(id) AS (
   SELECT ${dependency} UNION
   SELECT l.targetId FROM TaskLink l JOIN needed ON l.taskId=needed.id WHERE l.kind='DEPENDS' UNION
   SELECT l.taskId FROM TaskLink l JOIN needed ON l.targetId=needed.id WHERE l.kind='PARENT'
  ) SELECT id FROM needed WHERE id=${origin} LIMIT 1`;
  if (cycles.length) throw new Error("Circular dependency");
  return tx.taskLink.create({ data });
}

export function changeTool(actor: SafeUser, taskId: string, version: number, tool: TaskTool) {
  return prisma.$transaction(async (tx) => {
    const task = await writableTask(tx, actor, taskId, version);
    const now = new Date();
    const data: Prisma.TaskUncheckedUpdateInput = {
      updatedById: actor.id,
      version: { increment: 1 },
    };
    let eventType: TaskEventType = "DETAILS";
    let detail: string | undefined;
    switch (tool.type) {
      case "block": {
        if (task.status !== "OPEN" || Boolean(task.blockedAt) === Boolean(tool.reason))
          throw new Error("Invalid block");
        data.blockReason = tool.reason;
        data.blockedAt = tool.reason ? now : null;
        detail = tool.reason ?? task.blockReason ?? undefined;
        if (tool.reason) {
          await tx.blockPeriod.create({ data: { taskId, reason: tool.reason, start: now } });
          eventType = "BLOCKED";
        } else {
          await closeBlock(tx, taskId, now);
          eventType = "UNBLOCKED";
        }
        break;
      }
      case "start": {
        if (task.columnId || task.status !== "OPEN" || tool.active === Boolean(task.startedAt))
          throw new Error("Invalid start");
        data.startedAt = tool.active ? now : null;
        eventType = tool.active ? "WORK_STARTED" : "WORK_STOPPED";
        break;
      }
      case "check-add":
        await tx.checklistItem.create({ data: { taskId, title: tool.title } });
        eventType = "CHECKLIST";
        detail = tool.title;
        break;
      case "check":
        await tx.checklistItem.update({
          where: { taskId, id: tool.id },
          data: { done: tool.done },
        });
        eventType = "CHECKLIST";
        break;
      case "check-remove":
        await tx.checklistItem.delete({ where: { taskId, id: tool.id } });
        eventType = "CHECKLIST";
        break;
      case "file-remove":
        await tx.attachment.delete({ where: { id: tool.id, taskId }, select: { id: true } });
        eventType = "ATTACHMENT";
        break;
      case "time":
        await tx.workLog.create({
          data: { taskId, userId: actor.id, minutes: tool.minutes, note: tool.note },
        });
        eventType = "TIME_LOGGED";
        detail = tool.minutes + " min";
        break;
      case "time-remove":
        await tx.workLog.delete({
          where: { taskId, id: tool.id, ...(actor.role === "ADMIN" ? {} : { userId: actor.id }) },
        });
        eventType = "TIME_LOGGED";
        break;
      case "link":
        await link(tx, actor, task, tool);
        eventType = "LINK";
        detail = tool.kind;
        break;
      case "assign": {
        if (!tool.remove && task.assigneeId === tool.userId) throw new Error("Already assigned");
        const key = { taskId, userId: tool.userId, kind: "ASSIGNEE" };
        const board = task.column?.board;
        if (tool.remove) await tx.taskPerson.delete({ where: { taskId_userId_kind: key } });
        else {
          const where = task.adminOnly
            ? { role: "ADMIN" as const }
            : board?.visibility === "RESTRICTED"
              ? eligibleAssignees(board.id)
              : {};
          await tx.user.findFirstOrThrow({
            where: { ...where, id: tool.userId },
            select: { id: true },
          });
          await tx.taskPerson.create({ data: key });
        }
        eventType = "PARTICIPANT";
        break;
      }
      case "details": {
        const { plannedAt, repeatAt, repeatDays, ...rest } = tool.data;
        if (plannedAt && task.dueDate && plannedAt > task.dueDate.toISOString().slice(0, 10))
          throw new Error("Start date follows due date");
        if (Boolean(repeatDays) !== Boolean(repeatAt))
          throw new Error("Choose a date and interval together");
        Object.assign(data, rest, {
          plannedAt: plannedAt ? new Date(plannedAt) : null,
          repeatDays,
          repeatAt: repeatAt ? new Date(repeatAt) : null,
        });
        break;
      }
      case "backlog": {
        if (task.columnId || task.status !== "OPEN") throw new Error("Not in backlog");
        const items = await tx.task.findMany({
          where: { adminOnly: task.adminOnly, columnId: null, status: "OPEN", archivedAt: null },
          select: { id: true, backlogRank: true },
          orderBy: [{ backlogRank: "asc" }, { createdAt: "asc" }, { id: "asc" }],
        });
        const index = items.findIndex((i) => i.id === taskId);
        const target = index + (tool.direction === "up" ? -1 : 1);
        if (!items[target]) return task;
        const neighbor = items[target];
        if (new Set(items.map((item) => item.backlogRank)).size === items.length) {
          data.backlogRank = neighbor.backlogRank;
          await tx.$executeRaw`UPDATE Task SET backlogRank=${task.backlogRank} WHERE id=${neighbor.id}`;
        } else {
          // A board deletion or a restore may introduce ties. Compact once, in a single statement.
          await tx.$executeRaw`WITH ranks AS (
            SELECT id, row_number() OVER (ORDER BY backlogRank,createdAt,id) AS rank
            FROM Task WHERE adminOnly=${task.adminOnly} AND columnId IS NULL AND archivedAt IS NULL AND status='OPEN'
          ) UPDATE Task SET backlogRank=CASE WHEN id=${task.id} THEN ${target + 1} WHEN id=${neighbor.id} THEN ${index + 1}
            ELSE (SELECT rank FROM ranks WHERE ranks.id=Task.id) END WHERE id IN (SELECT id FROM ranks)`;
        }
        detail = tool.direction;
        break;
      }
    }
    let saved = await tx.task.update({
      where: { id: taskId, version },
      data,
      include: taskInclude,
    });
    if (tool.type === "start") await visit(tx, saved, null, false, now);
    if (eventType === "BLOCKED") saved = await applyRules(tx, saved, actor, "BLOCKED");
    await record(tx, actor, taskId, [{ eventType, newValue: detail }, ...changes(task, saved)]);
    return saved;
  });
}

export async function uploadFile(actor: SafeUser, taskId: string, version: number, file: File) {
  if (!(file instanceof File) || !file.size || file.size > 2 * 1024 * 1024)
    throw new Error("Invalid upload");
  const name = file.name.replace(/[\x00-\x1f\x7f/\\]/g, "_").slice(0, 200) || "download";
  const bytes = new Uint8Array(await file.arrayBuffer());
  const safeType = ["image/png", "image/jpeg", "image/gif", "image/webp"].includes(file.type)
    ? file.type
    : "application/octet-stream";
  await prisma.$transaction(async (tx) => {
    await writableTask(tx, actor, taskId, version);
    await tx.attachment.create({
      data: { name, type: safeType, size: file.size, content: bytes, taskId },
      select: { id: true },
    });
    await tx.task.update({
      where: { id: taskId, version },
      data: { version: { increment: 1 }, updatedById: actor.id },
    });
    await record(tx, actor, taskId, [{ eventType: "ATTACHMENT", newValue: name }]);
  });
}
