import { expect, it } from "vitest";
import { signIn, user } from "./fixtures";
import { prisma } from "@/lib/db/client";
import {
  createBoard,
  deleteBoard,
  getBoardAccess,
  updateBoardAccess,
} from "@/features/boards/actions";
import { getBoard, getBoardSummaries } from "@/features/boards/queries";
import { updateUser } from "@/features/users/actions";
import { getAssignableUsers } from "@/features/users/queries";
import {
  getTaskDetail,
  getTaskHistory,
  getTaskPage,
  getVisibleLabels,
} from "@/features/tasks/queries";
import { parseFilters } from "@/features/tasks/filters";
import { addComment, addTaskLabel, deleteComment } from "@/features/tasks/collaboration-actions";
import {
  createTask,
  deleteTask,
  createBacklogTask,
  updateTask,
  moveTask,
  archiveTask,
  restoreTask,
  assignTaskToBoard,
  unassignTaskFromBoard,
} from "@/features/tasks/actions";

async function setup() {
  const admin = await user("admin", "ADMIN");
  const editor = await user("editor");
  const other = await user("other");
  const viewer = await user("viewer", "VIEWER");
  await signIn(admin);
  const shared = await createBoard("Team");
  const board = await createBoard("Private", "RESTRICTED");
  const card = await createTask(board.columns[0].id, "Restricted task");
  const members = [
    { userId: editor.id, role: "EDITOR" as const },
    { userId: viewer.id, role: "VIEWER" as const },
  ];
  await updateBoardAccess(board.id, { visibility: "RESTRICTED", version: 1, members });
  return { admin, editor, other, viewer, shared, board, card, members };
}

it("filters restricted data from every read and validates source and destination on writes", async () => {
  const { other, board, card, shared } = await setup();
  const comment = await addComment(card.id, "Private comment");
  const label = await addTaskLabel(card.id, 1, { name: "Restricted label", color: "ROSE" });
  await signIn(other);
  expect((await getBoardSummaries()).map((b) => b.id)).toEqual([shared.id]);
  expect(await getBoard(board.id)).toBeNull();
  expect(await getTaskDetail(card.id)).toBeNull();
  expect(await getTaskHistory(card.id)).toEqual([]);
  expect(await getVisibleLabels()).toEqual([]);
  for (const filter of [{}, { q: "Restricted" }, { board: board.id }, { label: label.id }]) {
    expect((await getTaskPage(parseFilters(filter))).total).toBe(0);
  }
  await expect(getAssignableUsers(board.columns[0].id)).rejects.toThrow();
  await expect(getBoardAccess(board.id)).rejects.toThrow("Forbidden");
  await expect(createTask(board.columns[0].id, "Private")).rejects.toThrow();
  await expect(updateTask(card.id, { title: "x" }, 2)).rejects.toThrow();
  await expect(moveTask(card.id, board.columns[2].id, 0, 2)).rejects.toThrow();
  await expect(assignTaskToBoard(card.id, shared.id, 2)).rejects.toThrow();
  await expect(unassignTaskFromBoard(card.id, 2)).rejects.toThrow();
  await expect(addComment(card.id, "new")).rejects.toThrow();
  await expect(deleteComment(card.id, comment.id, 1)).rejects.toThrow();
  await expect(addTaskLabel(card.id, 2, { name: "Other", color: "BLUE" })).rejects.toThrow();
  await expect(archiveTask(card.id, 2)).rejects.toThrow();
  await expect(deleteTask(card.id, 2)).rejects.toThrow();
  const backlog = await createBacklogTask("Public");
  await expect(assignTaskToBoard(backlog.id, board.id, 1)).rejects.toThrow();
  expect((await getTaskPage(parseFilters({}))).total).toBe(1);
});

it("respects board read-only overrides and the global viewer ceiling", async () => {
  const { editor, viewer, board, shared, card } = await setup();
  await updateBoardAccess(shared.id, {
    visibility: "TEAM",
    version: 1,
    members: [{ userId: editor.id, role: "VIEWER" }],
  });
  await expect(
    updateBoardAccess(board.id, {
      visibility: "RESTRICTED",
      version: 2,
      members: [{ userId: viewer.id, role: "EDITOR" }],
    })
  ).rejects.toThrow(/Invalid/);
  expect((await getBoardAccess(board.id)).accessVersion).toBe(2);
  await signIn(viewer);
  expect(await getTaskDetail(card.id)).not.toBeNull();
  await expect(addComment(card.id, "no")).rejects.toThrow("Forbidden");
  await signIn(editor);
  const summaries = await getBoardSummaries();
  expect(summaries.find((b) => b.id === board.id)?.canEdit).toBe(true);
  expect(summaries.find((b) => b.id === shared.id)?.canEdit).toBe(false);
  await expect(createTask(shared.columns[0].id, "read-only")).rejects.toThrow();
  await expect(createTask(board.columns[0].id, "editable")).resolves.toMatchObject({
    status: "OPEN",
  });
  await expect(
    updateBoardAccess(board.id, { visibility: "TEAM", version: 2, members: [] })
  ).rejects.toThrow("Forbidden");
  await expect(unassignTaskFromBoard(card.id, 1)).rejects.toThrow(/administrator/);
  await expect(moveTask(card.id, board.columns[2].id, 0, 1)).resolves.toMatchObject({
    status: "DONE",
  });
});

it("guards access changes with versions and removes inaccessible assignees", async () => {
  const { editor, other, board, card, members } = await setup();
  const column = board.columns[0];
  const options = await getAssignableUsers(column.id);
  expect(options.map((u) => u.id)).not.toContain(other.id);
  await expect(updateTask(card.id, { assigneeId: other.id }, 1)).rejects.toThrow(/Assignee/);
  const assigned = await updateTask(card.id, { assigneeId: editor.id }, 1);
  if (!assigned) throw new Error("Unexpected conflict");
  await expect(
    updateBoardAccess(board.id, { visibility: "TEAM", version: 1, members: [] })
  ).rejects.toThrow();
  await expect(
    updateBoardAccess(board.id, {
      visibility: "TEAM",
      version: 2,
      members: [members[0], members[0]],
    })
  ).rejects.toThrow(/Duplicate/);
  await updateBoardAccess(board.id, { visibility: "RESTRICTED", version: 2, members: [] });
  const result = await getTaskDetail(card.id);
  expect(result).toMatchObject({ assigneeId: null, version: assigned.version + 1 });
  expect(result?.history.filter((h) => h.eventType === "ASSIGNEE_CHANGED")).toHaveLength(2);
  await signIn(editor);
  expect(await getTaskDetail(card.id)).toBeNull();
});

it("does not publish restricted tasks or their archives when a board disappears", async () => {
  const { board, shared, card, other, admin } = await setup();
  const another = await createTask(board.columns[0].id, "Archive");
  await archiveTask(another.id, 1);
  await deleteBoard(board.id);
  expect((await getTaskDetail(card.id))?.adminOnly).toBe(true);
  expect((await getTaskDetail(another.id))?.position).toBeNull();
  await signIn(other);
  expect((await getTaskPage(parseFilters({}))).total).toBe(0);
  expect((await getTaskPage(parseFilters({ view: "archive" }))).total).toBe(0);
  await expect(restoreTask(another.id, 3)).rejects.toThrow();
  await signIn(admin);
  const restored = await restoreTask(another.id, 3);
  expect(restored).toMatchObject({ adminOnly: true, position: 0 });
  const transferred = await assignTaskToBoard(card.id, shared.id, 2);
  expect(transferred.adminOnly).toBe(false);
  await signIn(other);
  expect(await getTaskDetail(card.id)).not.toBeNull();
  expect(await getTaskDetail(another.id)).toBeNull();
  expect(await prisma.boardMember.count()).toBe(0);
});

it("does not expose archived cards to non-members after an access change", async () => {
  const { board, card, editor, other } = await setup();
  const archived = await archiveTask(card.id, 1);
  await signIn(other);
  expect(await getTaskDetail(card.id)).toBeNull();
  await expect(restoreTask(card.id, archived.version)).rejects.toThrow();
  await signIn(editor);
  expect((await getTaskPage(parseFilters({ view: "archive", board: board.id }))).total).toBe(1);
  await expect(restoreTask(card.id, archived.version)).resolves.toMatchObject({ archivedAt: null });
});

it("applies role downgrades to board membership, edit rights and restricted assignments", async () => {
  const { board, editor, card, admin } = await setup();
  const second = await user("second", "ADMIN");
  await updateTask(card.id, { assigneeId: second.id }, 1);
  await updateUser(second.id, { role: "USER" });
  expect((await getTaskDetail(card.id))?.assigneeId).toBeNull();
  await updateUser(editor.id, { role: "VIEWER" });
  const access = await getBoardAccess(board.id);
  expect(access.members.find((m) => m.userId === editor.id)?.role).toBe("VIEWER");
  expect(access.accessVersion).toBe(3);
  await signIn(editor);
  expect((await getBoardSummaries()).find((b) => b.id === board.id)?.canEdit).toBe(false);
  await expect(createTask(board.columns[0].id, "Forbidden")).rejects.toThrow("Forbidden");
  await signIn(admin);
  expect((await getTaskDetail(card.id))?.version).toBe(3);
});

it("clears inaccessible assignments on explicit detachment and deletion of a restricted board", async () => {
  const { board, editor, card } = await setup();
  const first = await updateTask(card.id, { assigneeId: editor.id }, 1);
  if (!first) throw new Error("Unexpected conflict");
  const second = await createTask(board.columns[0].id, "More", "", "LOW", editor.id);
  const detached = await unassignTaskFromBoard(first.id, first.version);
  expect(detached).toMatchObject({ adminOnly: true, assigneeId: null });
  await expect(updateTask(first.id, { assigneeId: editor.id }, detached.version)).rejects.toThrow(
    /administrators/
  );
  await deleteBoard(board.id);
  expect(await getTaskDetail(second.id)).toMatchObject({
    adminOnly: true,
    assigneeId: null,
    version: 2,
  });
  expect((await getAssignableUsers(null, true)).map((account) => account.username)).toEqual([
    "admin",
  ]);
});

it("isolates label names and colors across visibility changes, deletion and reassignment", async () => {
  const { admin, other, board, shared, card } = await setup();
  const privateLabel = await addTaskLabel(card.id, 1, { name: "Sensitive", color: "ROSE" });
  await signIn(other);
  const old = await createBacklogTask("Public");
  const teamLabel = await addTaskLabel(old.id, 1, { name: "sensitive", color: "GREEN" });
  expect(teamLabel.id).not.toBe(privateLabel.id);
  expect(teamLabel.color).toBe("GREEN");
  expect(await getVisibleLabels()).toEqual([teamLabel]);
  await signIn(admin);
  await updateBoardAccess(board.id, { visibility: "TEAM", version: 2, members: [] });
  expect((await getTaskDetail(card.id))?.labels[0].label).toEqual(teamLabel);
  await updateBoardAccess(board.id, { visibility: "RESTRICTED", version: 3, members: [] });
  expect((await getTaskDetail(card.id))?.labels[0].label.scope).toBe("board:" + board.id);
  await deleteBoard(board.id);
  const detached = await getTaskDetail(card.id);
  expect(detached?.labels[0].label.scope).toBe("admins");
  const moved = await assignTaskToBoard(card.id, shared.id, detached!.version);
  expect(moved.labels[0].label).toEqual(teamLabel);
  expect(await prisma.label.count()).toBe(1);
});
