import { it, expect } from "vitest";
import { prisma } from "@/lib/db/client";
import { signIn, user } from "./fixtures";
import {
  createBoard,
  updateColumn,
  updateFlow,
  updateBoardAccess,
  createColumn,
  deleteBoard,
} from "@/features/boards/actions";
import {
  createTask,
  moveTask,
  archiveTask,
  restoreTask,
  createBacklogTask,
  assignTaskToBoard,
  trashTask,
} from "@/features/tasks/actions";
import { parseFilters } from "@/features/tasks/filters";
import {
  updateTool,
  addSubtask,
  watchTask,
  uploadAttachment,
  copyTask,
  bulkEdit,
} from "@/features/tasks/tool-actions";
import { getTaskDetail, getTaskPage } from "@/features/tasks/queries";
import { GET as getFile } from "@/app/api/files/[id]/route";

const policy = {
  wipLimit: null,
  hardLimit: false,
  allowedFrom: [],
  waiting: false,
  requireReady: false,
  entryPolicy: null,
  exitPolicy: null,
};
async function setup() {
  const owner = await user("owner", "ADMIN");
  await signIn(owner);
  const board = await createBoard("Flow", "RESTRICTED");
  const [todo, active, done] = board.columns;
  return { owner, board, todo, active, done };
}
it("enforces capacity on creation, transfer, restore and moving without corrupting ranks", async () => {
  const { todo, active, board } = await setup();
  await updateColumn(active.id, "Work", "IN_PROGRESS", { ...policy, wipLimit: 1, hardLimit: true });
  const a = await createTask(active.id, "First");
  expect(a.ticket?.number).toBeGreaterThan(0);
  expect(a.startedAt).toBeInstanceOf(Date);
  const b = await createTask(todo.id, "Next");
  const c = await createBacklogTask("Inbound");
  await expect(createTask(active.id, "Full")).rejects.toThrow(/limit/);
  await expect(assignTaskToBoard(c.id, board.id, 1, active.id)).rejects.toThrow(/limit/);
  await expect(moveTask(b.id, active.id, 0, 1)).rejects.toThrow(/limit/);
  await archiveTask(a.id, 1);
  await moveTask(b.id, active.id, 0, 1);
  await expect(restoreTask(a.id, 2)).rejects.toThrow(/limit/);
  expect((await getTaskDetail(a.id))?.position).toBeNull();
  await updateFlow(board.id, {
    wipLimit: 1,
    hardLimit: true,
    sleDays: 5,
    slePercent: 90,
    definitionOfDone: null,
    archiveDays: null,
  });
  const review = await createColumn(board.id, "Review", "IN_PROGRESS");
  await expect(createTask(review.id, "New")).rejects.toThrow(/board WIP/);
  const reviewed = await moveTask(b.id, review.id, 0, 2);
  expect(reviewed.startedAt).toEqual((await getTaskDetail(b.id))?.startedAt);
  expect((await getTaskDetail(b.id))?.stages).toHaveLength(3);
});
it("checks transitions and readiness, maintains time records and rejects link cycles", async () => {
  const { active, todo, done } = await setup();
  await updateColumn(done.id, "Released", "DONE", {
    ...policy,
    allowedFrom: [active.id],
    requireReady: true,
  });
  const a = await createTask(todo.id, "Parent");
  const b = await createTask(todo.id, "Child");
  await expect(moveTask(a.id, done.id, 0, 1)).rejects.toThrow(/transition/);
  await moveTask(a.id, active.id, 0, 1);
  await updateTool(b.id, 1, { type: "link", kind: "PARENT", targetId: a.id, remove: false });
  await expect(
    updateTool(a.id, 2, { type: "link", kind: "PARENT", targetId: b.id, remove: false })
  ).rejects.toThrow(/Circular/);
  await expect(moveTask(a.id, done.id, 0, 2)).rejects.toThrow(/Resolve/);
  await updateTool(b.id, 2, { type: "link", kind: "PARENT", targetId: a.id, remove: true });
  const blocked = await updateTool(a.id, 2, { type: "block", reason: "Waiting for a supplier" });
  await expect(moveTask(a.id, done.id, 0, blocked.version)).rejects.toThrow(/Resolve/);
  await updateTool(a.id, 3, { type: "block", reason: null });
  const checks = await updateTool(a.id, 4, { type: "check-add", title: "Audit" });
  await expect(moveTask(a.id, done.id, 0, 5)).rejects.toThrow(/Resolve/);
  await updateTool(a.id, 5, { type: "check", id: checks.checklist[0].id, done: true });
  await moveTask(a.id, done.id, 0, 6);
  const saved = await getTaskDetail(a.id);
  expect(saved?.blocks[0].end).toBeInstanceOf(Date);
  expect(saved?.stages[0].finished).toBe(true);
  expect(saved?.stages[0].startedAt).toEqual(blocked.startedAt);
  expect(saved?.stages.filter((s) => !s.leftAt)).toHaveLength(1);
});
it("scopes management, edits, subscriptions, notices and file access to board membership", async () => {
  const { board, owner, todo } = await setup();
  const lead = await user("lead");
  const outside = await user("outside");
  await updateBoardAccess(board.id, {
    visibility: "RESTRICTED",
    version: 1,
    members: [{ userId: lead.id, role: "MANAGER" }],
  });
  const a = await createTask(todo.id, "Private");
  await signIn(lead);
  await createColumn(board.id, "Review", "IN_PROGRESS");
  await expect(deleteBoard(board.id)).rejects.toThrow();
  await expect(
    updateBoardAccess(board.id, { visibility: "TEAM", version: 2, members: [] })
  ).rejects.toThrow();
  await watchTask(a.id, true);
  await signIn(owner);
  await uploadAttachment(a.id, 1, new File(["abc"], "sample.txt"));
  const saved = await getTaskDetail(a.id);
  expect(saved?.attachments[0]).not.toHaveProperty("content");
  const ctx = { params: Promise.resolve({ id: saved!.attachments[0].id }) };
  const request = new Request("https://example.com");
  expect(await (await getFile(request, ctx)).text()).toBe("abc");
  expect(await prisma.notice.count({ where: { userId: lead.id } })).toBe(1);
  await signIn(outside);
  await expect(watchTask(a.id, true)).rejects.toThrow();
  await expect(updateTool(a.id, 2, { type: "time", minutes: 5, note: "" })).rejects.toThrow();
  expect((await getFile(request, ctx)).status).toBe(404);
});
it("resets checklists on duplication, makes bulk edits atomic, restores trashed tasks", async () => {
  const { todo } = await setup();
  const a = await createTask(todo.id, "Work");
  const saved = await updateTool(a.id, 1, { type: "check-add", title: "Test" });
  await updateTool(a.id, 2, { type: "check", id: saved.checklist[0].id, done: true });
  const b = await copyTask(a.id, 3, "New");
  expect((await getTaskDetail(b))?.checklist[0].done).toBe(false);
  await expect(
    bulkEdit(
      [
        { id: b, version: 1 },
        { id: a.id, version: 1 },
      ],
      { type: "archive" }
    )
  ).rejects.toThrow();
  expect((await getTaskDetail(b))?.archivedAt).toBeNull();
  await trashTask(a.id, 3);
  expect((await getTaskDetail(a.id))?.trashedAt).toBeInstanceOf(Date);
  expect(await restoreTask(a.id, 4)).toMatchObject({ position: 1, trashedAt: null });
});

it("shares group capacity across selected stages, including restore, without double-counting internal moves", async () => {
  const { board, todo, active } = await setup();
  const review = await createColumn(board.id, "Review", "IN_PROGRESS");
  await updateFlow(board.id, {
    wipLimit: null,
    hardLimit: false,
    sleDays: null,
    slePercent: 85,
    definitionOfDone: null,
    archiveDays: null,
    wipGroups: [{ title: "Engineers", limit: 1, hard: true, columns: [active.id, review.id] }],
  });
  const a = await createTask(active.id, "In development");
  const b = await createTask(todo.id, "Ready");
  await expect(moveTask(b.id, review.id, 0, 1)).rejects.toThrow(/group WIP/);
  await moveTask(a.id, review.id, 0, 1);
  await archiveTask(a.id, 2);
  await moveTask(b.id, active.id, 0, 1);
  await expect(restoreTask(a.id, 3)).rejects.toThrow(/group WIP/);
  await expect(
    updateFlow(board.id, {
      wipLimit: null,
      hardLimit: false,
      sleDays: null,
      slePercent: 85,
      definitionOfDone: null,
      archiveDays: null,
      wipGroups: [{ title: "Invalid", limit: 1, hard: true, columns: ["wrong"] }],
    })
  ).rejects.toThrow();
});

it("preserves administrator-only visibility for duplicates and children after a board is removed", async () => {
  const { board, todo } = await setup();
  const item = await createTask(todo.id, "Protected");
  await deleteBoard(board.id);
  const copy = await copyTask(item.id, 2, "Protected copy");
  const child = await addSubtask(item.id, 2, "Protected child");
  for (const id of [copy, child]) expect((await getTaskDetail(id))?.adminOnly).toBe(true);
  await signIn(await user("outside"));
  for (const id of [copy, child]) expect(await getTaskDetail(id)).toBeNull();
});

it("keeps the priority of existing backlog work when new cards arrive", async () => {
  await signIn(await user("owner"));
  const a = await createBacklogTask("First");
  const b = await createBacklogTask("Second");
  await updateTool(b.id, 1, { type: "backlog", direction: "up" });
  const c = await createBacklogTask("Third");
  const list = await getTaskPage(parseFilters({ view: "backlog" }));
  expect(list.tasks.map((t) => t.id)).toEqual([b.id, a.id, c.id]);
});
