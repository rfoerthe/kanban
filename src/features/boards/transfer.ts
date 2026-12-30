import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { Prisma } from "@/generated/prisma/client";
import { ColumnCategory, TaskEventType } from "@/generated/prisma/enums";
import type { SafeUser, BoardVisibility } from "@/lib/types";
import { idSchema, titleSchema } from "@/lib/validation";
import { taskSchema, commentSchema, labelSchema, statusSchema } from "@/features/tasks/schemas";
import { customFields } from "@/features/tasks/tools-schema";
import { ruleSchema } from "@/features/automation/schemas";
import { flowSchema, policySchema, groupsSchema } from "./schemas";
import { audit } from "./management";

const columnData = policySchema.extend({
  id: idSchema,
  title: titleSchema,
  category: z.enum(ColumnCategory),
});
const layoutSchema = z.strictObject({
  settings: flowSchema,
  columns: z.array(columnData).max(200),
});
const date = z.iso.datetime();
const time = date.nullable();
const handle = z.string().trim().min(1).max(128);
const itemSchema = z.object({
  id: idSchema,
  columnId: idSchema,
  title: titleSchema,
  description: taskSchema.shape.description,
  priority: taskSchema.shape.priority,
  status: statusSchema,
  createdAt: date,
  updatedAt: date,
  completedAt: time,
  startedAt: time,
  plannedAt: time,
  dueDate: time,
  archivedAt: time,
  trashedAt: time,
  project: z.string().max(80).nullable(),
  estimate: z.int().positive().nullable(),
  fields: customFields,
  template: z.boolean(),
  repeatDays: z.int().positive().max(3650).nullable(),
  repeatAt: time,
  blockedAt: time,
  blockReason: z.string().max(500).nullable(),
  assignee: handle.nullable(),
  contributors: z.array(handle),
  labels: z.array(labelSchema),
  comments: z.array(
    z.object({ authorName: handle, body: commentSchema, createdAt: date, updatedAt: date })
  ),
  links: z.array(z.object({ kind: z.enum(["PARENT", "DEPENDS"]), targetId: idSchema })),
  checklist: z.array(z.object({ title: titleSchema, done: z.boolean() })),
  workLogs: z.array(
    z.object({
      minutes: z.int().positive().max(1440),
      note: z.string().max(500),
      createdAt: date,
      author: handle.nullable(),
    })
  ),
  blocks: z.array(z.object({ reason: z.string().max(500), start: date, end: time })),
  stages: z.array(
    z.object({
      columnId: idSchema.nullable(),
      title: titleSchema,
      category: z.string().max(30),
      waiting: z.boolean(),
      enteredAt: date,
      leftAt: time,
      startedAt: time,
      finished: z.boolean(),
    })
  ),
  history: z.array(
    z.object({
      actorName: handle,
      eventType: z.enum(TaskEventType),
      oldValue: z.json().nullable(),
      newValue: z.json().nullable(),
      legacyType: z.string().nullable(),
      legacyDetail: z.string().nullable(),
      createdAt: date,
    })
  ),
  attachments: z.array(
    z.object({
      name: z
        .string()
        .min(1)
        .max(200)
        .regex(/^[^\x00-\x1f/\\]+$/),
      type: z.string().max(100),
      content: z.base64().max(2800000),
      createdAt: date,
    })
  ),
});
const snapshotSchema = z.strictObject({
  format: z.literal("kanban-board-v1"),
  title: titleSchema,
  layout: layoutSchema,
  items: z.array(itemSchema).max(5000),
  rules: z
    .array(
      ruleSchema.safeExtend({
        enabled: z.boolean().default(false),
        assignee: handle.nullable().optional(),
      })
    )
    .max(500),
  members: z
    .array(z.object({ username: handle, role: z.enum(["VIEWER", "EDITOR", "MANAGER"]) }))
    .max(5000)
    .default([]),
});
const json = <T>(value: T) => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

export async function layoutFor(id: string, db: Prisma.TransactionClient = prisma) {
  const b = await db.board.findUniqueOrThrow({
    where: { id },
    include: { columns: { orderBy: { position: "asc" } } },
  });
  return layoutSchema.parse({
    settings: {
      wipGroups: groupsSchema.parse(b.wipGroups ?? []),
      wipLimit: b.wipLimit,
      hardLimit: b.hardLimit,
      sleDays: b.sleDays,
      slePercent: b.slePercent,
      definitionOfDone: b.definitionOfDone,
      archiveDays: b.archiveDays,
    },
    columns: b.columns.map((column) => ({
      id: column.id,
      title: column.title,
      category: column.category,
      hardLimit: column.hardLimit,
      wipLimit: column.wipLimit,
      waiting: column.waiting,
      requireReady: column.requireReady,
      entryPolicy: column.entryPolicy,
      exitPolicy: column.exitPolicy,
      allowedFrom: column.allowedFrom ?? [],
    })),
  });
}

function idsFor(keys: string[]) {
  const ids = new Map(keys.map((key) => [key, randomUUID()]));
  if (ids.size !== keys.length) throw new Error("Duplicate identifier");
  return (source: string) => {
    const id = ids.get(source);
    if (!id) throw new Error("Invalid reference");
    return id;
  };
}

export async function createLayout(
  tx: Prisma.TransactionClient,
  config: unknown,
  title: string,
  visibility: BoardVisibility
) {
  const layout = layoutSchema.parse(config);
  const columnId = idsFor(layout.columns.map((c) => c.id));
  const columns = layout.columns.map(({ allowedFrom, id, ...c }, position) => ({
    ...c,
    position,
    id: columnId(id),
    allowedFrom: allowedFrom.map(columnId),
  }));
  const wipGroups =
    layout.settings.wipGroups?.map((group) => ({
      ...group,
      columns: group.columns.map(columnId),
    })) ?? [];
  const board = await tx.board.create({
    data: { title, visibility, ...layout.settings, wipGroups, columns: { create: columns } },
  });
  return { board, columnId };
}

export async function exportBoard(id: string) {
  const { layout, board, rows, assignments } = await prisma.$transaction(
    async (tx) => {
      const layout = await layoutFor(id, tx);
      const board = await tx.board.findUniqueOrThrow({
        where: { id },
        select: {
          title: true,
          rules: true,
          members: { select: { role: true, user: { select: { username: true } } } },
        },
      });
      const assignments = await tx.user.findMany({
        where: { id: { in: board.rules.filter((r) => r.action === "ASSIGN").map((r) => r.value) } },
        select: { id: true, username: true },
      });
      const rows = await tx.task.findMany({
        where: { column: { boardId: id } },
        orderBy: [{ columnId: "asc" }, { position: "asc" }],
        include: {
          assignee: { select: { username: true } },
          people: { where: { kind: "ASSIGNEE" }, select: { user: { select: { username: true } } } },
          labels: { select: { label: { select: { name: true, color: true } } } },
          comments: { orderBy: { createdAt: "asc" } },
          links: true,
          checklist: { orderBy: { id: "asc" } },
          workLogs: { include: { user: { select: { username: true } } } },
          blocks: true,
          history: true,
          stages: { where: { boardId: id } },
          attachments: true,
        },
      });
      return { layout, board, rows, assignments };
    },
    { timeout: 30000 }
  );
  const items = rows.map((t) => ({
    ...t,
    assignee: t.assignee?.username ?? null,
    contributors: t.people.map((p) => p.user.username),
    fields: t.fields ?? [],
    labels: t.labels.map((l) => l.label),
    workLogs: t.workLogs.map((log) => ({ ...log, author: log.user?.username ?? null })),
    attachments: t.attachments.map((f) => ({
      ...f,
      content: Buffer.from(f.content).toString("base64"),
    })),
  }));
  const rules = board.rules.map(({ trigger, priority, columnId, action, value, enabled }) => ({
    trigger,
    priority,
    columnId,
    action,
    value,
    enabled,
    assignee:
      action === "ASSIGN" ? (assignments.find((u) => u.id === value)?.username ?? null) : null,
  }));
  const members = board.members.map((m) => ({ username: m.user.username, role: m.role }));
  return snapshotSchema.parse(
    json({ format: "kanban-board-v1", title: board.title, layout, items, rules, members })
  );
}

function verifyGraph(items: z.infer<typeof itemSchema>[]) {
  const edges = new Map(items.map((item) => [item.id, [] as string[]]));
  for (const item of items)
    for (const link of item.links) {
      const [a, b] = link.kind === "PARENT" ? [link.targetId, item.id] : [item.id, link.targetId];
      if (!edges.has(a) || !edges.has(b)) throw new Error("Missing linked item");
      edges.get(a)!.push(b);
    }
  const done = new Set<string>(),
    active = new Set<string>();
  function check(id: string) {
    if (active.has(id)) throw new Error("Circular reference");
    if (done.has(id)) return;
    active.add(id);
    for (const other of edges.get(id)!) check(other);
    active.delete(id);
    done.add(id);
  }
  for (const id of edges.keys()) check(id);
}

// Import into a fresh restricted board. Only a separate administrator choice may grant access.
export async function importBoard(
  actor: SafeUser,
  raw: unknown,
  options: { members?: boolean; schedules?: boolean } = {}
) {
  if (actor.role !== "ADMIN") throw new Error("Forbidden");
  const snapshot = snapshotSchema.parse(raw);
  verifyGraph(snapshot.items);
  const taskId = idsFor(snapshot.items.map((t) => t.id));
  return prisma.$transaction(
    async (tx) => {
      const { board, columnId } = await createLayout(
        tx,
        snapshot.layout,
        snapshot.title,
        "RESTRICTED"
      );
      const users = await tx.user.findMany({ select: { id: true, username: true, role: true } });
      const userIds = new Map(users.map((u) => [u.username, u.id]));
      const eligible = new Map(
        users.filter((u) => u.role === "ADMIN").map((u) => [u.username, u.id])
      );
      if (options.members) {
        const roles = new Map(snapshot.members.map((m) => [m.username, m.role]));
        // Explicit membership takes precedence. Matched assignees otherwise get read access only.
        for (const item of snapshot.items)
          for (const name of [item.assignee, ...item.contributors]) {
            if (name && !roles.has(name)) roles.set(name, "VIEWER");
          }
        const grants: Prisma.BoardMemberCreateManyInput[] = [];
        for (const u of users) {
          const role = roles.get(u.username);
          if (!role || u.role === "ADMIN") continue;
          grants.push({
            userId: u.id,
            boardId: board.id,
            role: u.role === "VIEWER" || role === "VIEWER" ? "VIEWER" : "EDITOR",
          });
          eligible.set(u.username, u.id);
        }
        if (grants.length) await tx.boardMember.createMany({ data: grants });
      }
      const ranks = new Map<string, number>();
      const links: Prisma.TaskLinkCreateManyInput[] = [];
      const labels = new Map<string, string>();
      for (const item of snapshot.items) {
        const {
          id: oldId,
          columnId: oldColumn,
          assignee,
          contributors,
          attachments,
          history,
          blocks,
          stages,
          links: relations,
          workLogs,
          checklist,
          comments,
          labels: tags,
          ...fields
        } = item;
        const id = taskId(oldId);
        const target = columnId(oldColumn);
        const category = snapshot.layout.columns.find((c) => c.id === oldColumn)!.category;
        const position = item.archivedAt ? null : (ranks.get(target) ?? 0);
        if (position !== null) {
          if ((category === "DONE") !== (item.status === "DONE"))
            throw new Error("Invalid workflow stage");
          ranks.set(target, position + 1);
        }
        const preserved = assignee && eligible.get(assignee);
        await tx.task.create({
          data: {
            ...fields,
            id,
            columnId: target,
            position,
            assigneeId: preserved || null,
            createdById: actor.id,
            updatedById: actor.id,
            repeatDays: options.schedules ? item.repeatDays : null,
            repeatAt: options.schedules ? item.repeatAt : null,
          },
        });
        for (const name of contributors) {
          const userId = eligible.get(name);
          if (userId)
            await tx.taskPerson.create({ data: { taskId: id, userId, kind: "ASSIGNEE" } });
        }
        if (checklist.length)
          await tx.checklistItem.createMany({ data: checklist.map((c) => ({ ...c, taskId: id })) });
        if (comments.length)
          await tx.taskComment.createMany({ data: comments.map((c) => ({ ...c, taskId: id })) });
        if (blocks.length)
          await tx.blockPeriod.createMany({ data: blocks.map((b) => ({ ...b, taskId: id })) });
        if (workLogs.length)
          await tx.workLog.createMany({
            data: workLogs.map(({ author, ...log }) => ({
              ...log,
              userId: author ? userIds.get(author) : null,
              taskId: id,
            })),
          });
        if (stages.length)
          await tx.stageVisit.createMany({
            data: stages.map((s) => ({
              ...s,
              taskId: id,
              boardId: board.id,
              columnId:
                s.columnId && snapshot.layout.columns.some((c) => c.id === s.columnId)
                  ? columnId(s.columnId)
                  : null,
            })),
          });
        if (history.length)
          await tx.taskHistory.createMany({
            data: history.map((h) => ({
              ...h,
              taskId: id,
              oldValue: h.oldValue ?? undefined,
              newValue: h.newValue ?? undefined,
            })),
          });
        for (const f of attachments) {
          const content = Buffer.from(f.content, "base64");
          if (content.length > 2097152) throw new Error("File too large");
          await tx.attachment.create({
            data: { ...f, taskId: id, content, size: content.length },
            select: { id: true },
          });
        }
        for (const tag of tags) {
          const nameKey = tag.name.toLowerCase();
          let labelId = labels.get(nameKey);
          if (!labelId) {
            labelId = (
              await tx.label.create({ data: { ...tag, scope: "board:" + board.id, nameKey } })
            ).id;
            labels.set(nameKey, labelId);
          }
          await tx.taskLabel.create({ data: { taskId: id, labelId } });
        }
        for (const link of relations)
          links.push({ kind: link.kind, taskId: id, targetId: taskId(link.targetId) });
      }
      if (links.length) await tx.taskLink.createMany({ data: links });
      for (const { assignee, ...rule } of snapshot.rules) {
        const value =
          rule.action === "ASSIGN" ? (assignee ? eligible.get(assignee) : null) : rule.value;
        if (!value) continue;
        await tx.automation.create({
          data: {
            ...rule,
            value,
            boardId: board.id,
            columnId: rule.columnId ? columnId(rule.columnId) : null,
            enabled: !!options.schedules && rule.enabled,
          },
        });
      }
      if (!options.schedules)
        await tx.board.update({ where: { id: board.id }, data: { archiveDays: null } });
      if (options.members) await audit(actor, "IMPORT_MEMBERS", board.id, tx);
      if (options.schedules) await audit(actor, "IMPORT_SCHEDULES", board.id, tx);
      await audit(actor, "BOARD_IMPORTED", board.id, tx);
      return board.id;
    },
    { timeout: 60000 }
  );
}
