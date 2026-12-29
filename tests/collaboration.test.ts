import { expect, it } from "vitest";
import { signIn, user } from "./fixtures";
import { prisma } from "@/lib/db/client";
import { createBoard, updateColumn, deleteColumn } from "@/features/boards/actions";
import { getBoard } from "@/features/boards/queries";
import {
  createBacklogTask,
  createTask,
  deleteTask,
  moveTask,
  archiveTask,
  restoreTask,
  updateTask,
} from "@/features/tasks/actions";
import {
  addComment,
  deleteComment,
  updateComment,
  addTaskLabel,
  removeTaskLabel,
} from "@/features/tasks/collaboration-actions";
import { getTaskDetail, getTaskPage, getVisibleLabels } from "@/features/tasks/queries";
import { parseFilters } from "@/features/tasks/filters";
import { deleteUser } from "@/features/users/actions";

it("allows only authors to edit comments, and administrators can moderate without retaining deleted text", async () => {
  const author = await user("author");
  const other = await user("other");
  const admin = await user("admin", "ADMIN");
  await signIn(author);
  const a = await createBacklogTask("First");
  const b = await createBacklogTask("Second");
  await expect(addComment(a.id, "   ")).rejects.toThrow();
  const comment = await addComment(a.id, "private text");
  await expect(updateComment(b.id, comment.id, 1, "wrong task")).rejects.toThrow();
  const edited = await updateComment(a.id, comment.id, 1, "new private text");
  expect(edited.version).toBe(2);
  await expect(updateComment(a.id, comment.id, 1, "stale")).rejects.toThrow();
  await signIn(other);
  await expect(updateComment(a.id, comment.id, 2, "not author")).rejects.toThrow();
  await expect(deleteComment(a.id, comment.id, 2)).rejects.toThrow();
  await signIn(admin);
  await expect(updateComment(a.id, comment.id, 2, "not author")).rejects.toThrow();
  await deleteUser(author.id);
  const previous = await getTaskDetail(a.id);
  expect(previous?.comments[0]).toMatchObject({ authorId: null, authorName: "author" });
  await deleteComment(a.id, comment.id, 2);
  const result = await getTaskDetail(a.id);
  expect(result?.comments).toHaveLength(0);
  expect(result?.history.filter((h) => h.eventType.startsWith("COMMENT_"))).toHaveLength(3);
  expect(JSON.stringify(result?.history)).not.toContain("private text");
});

it("normalizes and reuses labels, filters by them, and keeps labels attached to other tasks", async () => {
  await signIn(await user("editor"));
  const one = await createBacklogTask("One");
  const two = await createBacklogTask("Two");
  const label = await addTaskLabel(one.id, 1, { name: "  Front   End ", color: "BLUE" });
  const shared = await addTaskLabel(two.id, 1, { name: "front end", color: "GREEN" });
  expect(shared).toEqual(label);
  expect(label.name).toBe("Front End");
  await addTaskLabel(one.id, 2, { name: "Front End", color: "BLUE" });
  expect((await getTaskDetail(one.id))?.version).toBe(2);
  expect((await getTaskPage(parseFilters({ label: label.id }))).total).toBe(2);
  await expect(removeTaskLabel(one.id, 1, label.id)).rejects.toThrow(/changed/);
  await removeTaskLabel(one.id, 2, label.id);
  expect((await getTaskPage(parseFilters({ label: label.id }))).tasks[0].id).toBe(two.id);
  expect(await getVisibleLabels()).toEqual([label]);
  await removeTaskLabel(two.id, 2, label.id);
  expect(await getVisibleLabels()).toEqual([]);
  expect(await prisma.label.count()).toBe(0);
});

it("archives without rank collisions and restores against the current workflow stage", async () => {
  await signIn(await user("admin", "ADMIN"));
  const board = await createBoard("Work");
  const column = board.columns[0];
  const a = await createTask(column.id, "A");
  const b = await createTask(column.id, "B");
  const c = await createTask(column.id, "C");
  await addComment(a.id, "Keep me");
  const saved = await archiveTask(a.id, a.version);
  await archiveTask(b.id, b.version);
  expect(saved).toMatchObject({ position: null, columnId: column.id });
  expect((await getBoard(board.id))?.columns[0].tasks.map((t) => t.title)).toEqual(["C"]);
  expect((await getTaskPage(parseFilters({}))).total).toBe(1);
  expect((await getTaskPage(parseFilters({ view: "archive" }))).total).toBe(2);
  await expect(moveTask(a.id, board.columns[2].id, 0, saved.version)).rejects.toThrow();
  await expect(updateTask(a.id, { title: "Blocked" }, saved.version)).rejects.toThrow();
  await expect(deleteTask(a.id, saved.version)).rejects.toThrow();
  await expect(addComment(a.id, "Blocked")).rejects.toThrow();
  await expect(
    addTaskLabel(a.id, saved.version, { name: "Blocked", color: "BLUE" })
  ).rejects.toThrow();
  await deleteTask(c.id, 1);
  await expect(deleteColumn(column.id)).rejects.toThrow(/Move/);
  await updateColumn(column.id, "Released", "DONE");
  await createTask(column.id, "D");
  const restored = await restoreTask(a.id, saved.version);
  expect(restored).toMatchObject({
    archivedAt: null,
    columnId: column.id,
    position: 1,
    status: "DONE",
  });
  expect((await getTaskDetail(a.id))?.comments[0].body).toBe("Keep me");
  await expect(restoreTask(a.id, saved.version)).rejects.toThrow();
  expect((await getBoard(board.id))?.columns[0].tasks.map((t) => t.title)).toEqual(["D", "A"]);
});

it("keeps a standalone task's lifecycle on archive and restore", async () => {
  await signIn(await user("editor"));
  const task = await createBacklogTask("Stopped", "", "LOW", "CANCELLED");
  const archive = await archiveTask(task.id, 1);
  const restored = await restoreTask(task.id, archive.version);
  expect(restored).toMatchObject({ status: "CANCELLED", position: 0, archivedAt: null });
});

it("rolls back comments, labels and archiving if event insertion fails", async () => {
  await signIn(await user("editor"));
  const task = await createBacklogTask("Test");
  await prisma.$executeRawUnsafe(
    "CREATE TRIGGER fail_log BEFORE INSERT ON TaskHistory BEGIN SELECT RAISE(ABORT, 'no event'); END"
  );
  try {
    await expect(addComment(task.id, "Not persisted")).rejects.toThrow();
    await expect(addTaskLabel(task.id, 1, { name: "Temporary", color: "SLATE" })).rejects.toThrow();
    await expect(archiveTask(task.id, 1)).rejects.toThrow();
    expect(await prisma.taskComment.count()).toBe(0);
    expect(await prisma.label.count()).toBe(0);
    expect(await getTaskDetail(task.id)).toMatchObject({ version: 1, archivedAt: null });
  } finally {
    await prisma.$executeRawUnsafe("DROP TRIGGER fail_log");
  }
});
