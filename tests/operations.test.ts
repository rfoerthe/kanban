import { it, expect } from "vitest";
import { prisma } from "@/lib/db/client";
import { signIn, user } from "./fixtures";
import {
  createBoard,
  updateFlow,
  updateColumn,
  updateBoardAccess,
} from "@/features/boards/actions";
import { createTask, moveTask, archiveTask } from "@/features/tasks/actions";
import { updateTool, watchTask, uploadAttachment } from "@/features/tasks/tool-actions";
import { addComment, addTaskLabel } from "@/features/tasks/collaboration-actions";
import { getTaskDetail } from "@/features/tasks/queries";
import { calendar, csv, workbook } from "@/features/reports/export";
import { getBoard } from "@/features/boards/queries";
import { saveBoardTemplate, applyBoardTemplate } from "@/features/boards/template-actions";
import { exportBoard, importBoard } from "@/features/boards/transfer";
import { report } from "@/features/reports/queries";
import { calculate, day, percentile } from "@/features/reports/metrics";
import { addRule } from "@/features/automation/actions";
import { maintain } from "@/features/automation/jobs";
import { revision } from "@/features/collaboration/live";
import { inbox, searchWorkspace } from "@/features/collaboration/queries";
import { markRead } from "@/features/collaboration/actions";

async function setup() {
  const admin = await user("admin", "ADMIN");
  await signIn(admin);
  const board = await createBoard("Shipping", "RESTRICTED");
  const [todo, active, done] = board.columns;
  return { admin, board, todo, active, done };
}

it("computes time from actual stages and handles reopen, unknown starts and CSV formulas", async () => {
  const { board, admin, todo, active, done } = await setup();
  const task = await createTask(todo.id, "=UNTRUSTED");
  const now = new Date();
  await moveTask(task.id, active.id, 0, 1);
  await prisma.task.update({
    where: { id: task.id },
    data: { startedAt: new Date(+now - 3 * day) },
  });
  await moveTask(task.id, done.id, 0, 2);
  await createTask(done.id, "Unknown");
  await moveTask(task.id, active.id, 0, 3);
  const data = await report(admin, { board: board.id, days: "7" });
  const m = data!.metrics;
  expect(m.wip).toBe(1);
  expect(m.throughput).toBe(2);
  expect(m.measured).toBe(1);
  expect(m.median).toBeCloseTo(3, 3);
  expect(m.daily.at(-1)).toMatchObject({ active: 1, done: 1, late: 0, throughput: 2 });
  expect(percentile([3, 5, 1, 7, 9], 85)).toBe(9);
  expect(csv([["=TRAP", "x,y", 'a"b']])).toContain(`"'=TRAP","x,y","a""b"`);
  const xlsx = await workbook([
    ["Task", "Count"],
    ["ÄÖß", 3],
  ]);
  expect(Buffer.from(xlsx.subarray(0, 2)).toString()).toBe("PK");
  const ics = calendar([{ ...task, title: "X\r\nEND:VEVENT," + "ä".repeat(90), dueDate: now }]);
  expect(ics.match(/\r\nEND:VEVENT/g)).toHaveLength(1);
  expect(ics.split("\r\n").every((row) => Buffer.byteLength(row) <= 75)).toBe(true);
});

it("limits revisions, feeds, reports, labels and subscriptions to visible boards", async () => {
  const { admin, todo, board } = await setup();
  const editor = await user("ed");
  const before = await revision(editor);
  const task = await createTask(todo.id, "Roadmap");
  expect(await revision(editor)).toBe(before);
  expect(await report(editor, { board: board.id })).toBeNull();
  await updateBoardAccess(board.id, {
    visibility: "RESTRICTED",
    version: 1,
    members: [{ userId: editor.id, role: "EDITOR" }],
  });
  await signIn(editor);
  await watchTask(task.id, true);
  await signIn(admin);
  await addComment(task.id, "@ed budget");
  await signIn(editor);
  expect((await searchWorkspace("budget")).comments).toHaveLength(1);
  expect((await inbox()).messages.some((n) => n.kind === "MENTION")).toBe(true);
  await markRead();
  expect((await inbox()).messages.every((n) => n.readAt)).toBe(true);
  await signIn(admin);
  await updateBoardAccess(board.id, { visibility: "RESTRICTED", version: 2, members: [] });
  await signIn(editor);
  expect((await searchWorkspace("budget")).comments).toHaveLength(0);
  expect((await inbox()).messages).toHaveLength(0);
});

it("applies conditional rules and runs recurring work, reminders and archiving idempotently", async () => {
  const { admin, board, todo, done } = await setup();
  await addRule(board.id, {
    trigger: "CREATED",
    action: "LABEL",
    value: "Release",
    columnId: todo.id,
    priority: "HIGH",
  });
  await addRule(board.id, {
    trigger: "CREATED",
    action: "ASSIGN",
    value: admin.id,
    columnId: null,
    priority: null,
  });
  const task = await createTask(todo.id, "Report", "", "HIGH", null, "2026-03-01");
  expect(task.assigneeId).toBe(admin.id);
  expect(task.labels[0].label.name).toBe("Release");
  await updateTool(task.id, 1, {
    type: "details",
    data: {
      estimate: null,
      plannedAt: null,
      project: null,
      repeatAt: "2026-03-01",
      repeatDays: 7,
      template: false,
      fields: [],
    },
  });
  await updateFlow(board.id, {
    wipLimit: null,
    hardLimit: false,
    sleDays: null,
    slePercent: 85,
    definitionOfDone: null,
    archiveDays: 2,
  });
  const archived = await createTask(done.id, "Old");
  await prisma.task.update({
    where: { id: archived.id },
    data: { completedAt: new Date("2026-02-01") },
  });
  const now = new Date("2026-03-04T10:00:00Z");
  const first = await maintain(now);
  expect(first).toMatchObject({ created: 1, archived: 1, failed: 0, reminded: 2 });
  expect(await maintain(now)).toEqual({ created: 0, archived: 0, failed: 0, reminded: 0 });
  expect((await getTaskDetail(task.id))?.repeatAt?.toISOString().slice(0, 10)).toBe("2026-03-08");
});

it("copies workflows and round-trips board data without activating access or rules", async () => {
  const { admin, board, todo, active } = await setup();
  await updateColumn(active.id, "Working", "IN_PROGRESS", {
    allowedFrom: [todo.id],
    entryPolicy: "Ready",
    exitPolicy: null,
    requireReady: false,
    waiting: false,
    hardLimit: true,
    wipLimit: 3,
  });
  const source = await createTask(todo.id, "Scope");
  const parent = await createTask(todo.id, "Release");
  await updateTool(source.id, 1, { type: "check-add", title: "Confirm" });
  await updateTool(source.id, 2, {
    type: "link",
    kind: "PARENT",
    targetId: parent.id,
    remove: false,
  });
  await addTaskLabel(source.id, 3, { name: "Test", color: "GREEN" });
  await addComment(source.id, "Hello");
  await uploadAttachment(source.id, 4, new File(["Content"], "notes.txt"));
  await archiveTask(source.id, 5);
  const id = await saveBoardTemplate(board.id, "Copy");
  const layout = await applyBoardTemplate(id, "Layout", "TEAM");
  const newBoard = await getBoard(layout.id);
  expect(newBoard?.columns[1].allowedFrom).toEqual([newBoard?.columns[0].id]);
  const json = await exportBoard(board.id);
  expect(JSON.stringify(json)).not.toContain("passwordHash");
  const imported = await importBoard(admin, json);
  const cloned = await getBoard(imported);
  expect(cloned?.visibility).toBe("RESTRICTED");
  const item = await prisma.task.findFirstOrThrow({
    where: { column: { boardId: imported }, title: "Scope" },
  });
  const detail = await getTaskDetail(item.id);
  expect(detail?.comments[0].body).toBe("Hello");
  expect(detail?.links[0].target.title).toBe("Release");
  expect(detail?.attachments[0].size).toBe(7);
  expect(detail?.labels[0].label.name).toBe("Test");
  expect(detail?.checklist[0].done).toBe(false);
  expect(detail?.archivedAt).not.toBeNull();
  await expect(
    importBoard(admin, { ...json, items: [...json.items, ...json.items] })
  ).rejects.toThrow();
});

it("requires explicit import choices before matching people or resuming automation", async () => {
  const { board, admin, todo } = await setup();
  const member = await user("member");
  await updateBoardAccess(board.id, {
    version: 1,
    visibility: "RESTRICTED",
    members: [{ userId: member.id, role: "MANAGER" }],
  });
  await addRule(board.id, {
    trigger: "MOVED",
    action: "PRIORITY",
    value: "HIGH",
    priority: null,
    columnId: null,
  });
  const task = await createTask(todo.id, "Assigned", "", "MEDIUM", member.id);
  await updateTool(task.id, 1, {
    type: "details",
    data: {
      estimate: null,
      plannedAt: null,
      project: null,
      repeatAt: "2027-01-01",
      repeatDays: 7,
      template: false,
      fields: [],
    },
  });
  const snapshot = await exportBoard(board.id);
  const restricted = await importBoard(admin, snapshot);
  const restored = await importBoard(admin, snapshot, { members: true, schedules: true });
  expect(await prisma.automation.findFirst({ where: { boardId: restricted } })).toMatchObject({
    enabled: false,
  });
  expect(await prisma.automation.findFirst({ where: { boardId: restored } })).toMatchObject({
    enabled: true,
  });
  const source = await getBoard(restricted);
  expect(source?.columns[0].tasks[0]).toMatchObject({ assigneeId: null, repeatAt: null });
  await signIn(member);
  expect(await getBoard(restricted)).toBeNull();
  const card = (await getBoard(restored))?.columns[0].tasks[0];
  expect(card).toMatchObject({ assigneeId: member.id, repeatDays: 7 });
  expect(await prisma.boardMember.findFirst({ where: { boardId: restored } })).toMatchObject({
    role: "EDITOR",
  });
});

it("splits blocked time at transfers and keeps cumulative deliveries on archive and reopen", () => {
  const now = new Date("2026-03-12T12:00:00Z");
  const at = (days: number) => new Date(+now - days * day);
  const task = {
    id: "example",
    title: "Example",
    ticket: { number: 1 },
    createdAt: at(6),
    startedAt: at(5),
    status: "OPEN",
    dueDate: null,
    archivedAt: null,
    assignee: null,
    people: [],
    column: { category: "IN_PROGRESS", boardId: "b" },
    blocks: [{ reason: "Supplier", start: at(5), end: at(2) }],
    history: [],
    stages: [
      {
        title: "Review",
        boardId: "a",
        category: "IN_PROGRESS",
        waiting: false,
        enteredAt: at(5),
        leftAt: at(4),
        startedAt: at(5),
        finished: false,
      },
      {
        title: "Test",
        boardId: "b",
        category: "IN_PROGRESS",
        waiting: true,
        enteredAt: at(4),
        leftAt: at(2),
        startedAt: at(5),
        finished: false,
      },
      {
        title: "Done",
        boardId: "b",
        category: "DONE",
        waiting: false,
        enteredAt: at(2),
        leftAt: at(1),
        startedAt: at(5),
        finished: true,
      },
      {
        title: "Test",
        boardId: "b",
        category: "IN_PROGRESS",
        waiting: true,
        enteredAt: at(0.5),
        leftAt: null,
        startedAt: at(0.5),
        finished: false,
      },
    ],
  };
  const reportA = calculate([task], 7, now, "a");
  const reportB = calculate([task], 7, now, "b");
  expect(reportA.blocks).toEqual([["Supplier", 1]]);
  expect(reportB.blocks).toEqual([["Supplier", 2]]);
  expect(reportB.daily.at(-1)).toMatchObject({ done: 0, active: 1, delivered: 1 });
  expect(reportB.waiting).toBe(2.5);
  expect(calculate([task], 7, now).blocks).toEqual([["Supplier", 3]]);
});
