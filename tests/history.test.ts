import { beforeEach, expect, it } from "vitest";
import { prisma } from "@/lib/db/client";
import { signIn, user } from "./fixtures";
import { createBoard, deleteBoard, updateColumn } from "@/features/boards/actions";
import {
  createTask,
  createBacklogTask,
  updateTask,
  assignTaskToBoard,
  moveTask,
} from "@/features/tasks/actions";
import { getTaskHistory } from "@/features/tasks/queries";
import { describeEvent } from "@/features/tasks/describe-event";
import { updateUser, deleteUser } from "@/features/users/actions";

beforeEach(async () => {
  await signIn(await user("admin", "ADMIN"));
});

it("records the same structured assignments on boards and in the backlog", async () => {
  const person = await user("assignee");
  const board = await createBoard("Work");
  const a = await createBacklogTask("First", "", "LOW", "OPEN", person.id);
  const b = await createTask(board.columns[0].id, "Other", "", "LOW", person.id);
  for (const task of [a, b]) {
    const history = await getTaskHistory(task.id);
    expect(history).toHaveLength(2);
    expect(history.find((h) => h.eventType === "ASSIGNEE_CHANGED")).toMatchObject({
      oldValue: null,
      newValue: { id: person.id, username: "assignee" },
      actorName: "admin",
    });
    expect(history.find((h) => h.eventType === "CREATED")?.actorId).toBe(task.createdById);
  }
});

it("stores field-level changes and skips no-op edits", async () => {
  const task = await createBacklogTask("Old name", "", "LOW");
  const edited = await updateTask(
    task.id,
    {
      title: "New name",
      description: "Test",
      priority: "HIGH",
      dueDate: "2027-01-31",
    },
    task.version
  );
  if (!edited) throw new Error("Unexpected conflict");
  const untouched = await updateTask(task.id, { priority: "HIGH" }, edited.version);
  expect(untouched?.version).toBe(edited.version);
  const history = await getTaskHistory(task.id);
  expect(history).toHaveLength(5);
  expect(history.find((h) => h.eventType === "TITLE_CHANGED")).toMatchObject({
    oldValue: "Old name",
    newValue: "New name",
  });
  expect(history.find((h) => h.eventType === "DUE_DATE_CHANGED")?.newValue).toBe("2027-01-31");
  expect(history.map(describeEvent)).toContain("Priority changed · LOW → HIGH");
  await expect(updateTask(task.id, { dueDate: "2027-02-31" }, edited.version)).rejects.toThrow();
});

it("preserves actor attribution across renames and deletion", async () => {
  const author = await user("author");
  await signIn(author);
  const item = await createBacklogTask("Test");
  await signIn(await prisma.user.findUniqueOrThrow({ where: { username: "admin" } }));
  await updateUser(author.id, { username: "renamed" });
  expect((await getTaskHistory(item.id))[0]).toMatchObject({
    actorId: author.id,
    actorName: "author",
  });
  await deleteUser(author.id);
  expect((await getTaskHistory(item.id))[0]).toMatchObject({ actorId: null, actorName: "author" });
});

it("records the old and new placements, stage transitions and board removal", async () => {
  const board = await createBoard("Plan");
  const item = await createBacklogTask("Ship");
  const assigned = await assignTaskToBoard(item.id, board.id, item.version);
  const done = board.columns[2];
  await moveTask(item.id, done.id, 0, assigned.version);
  await updateColumn(done.id, "Review", "IN_PROGRESS");
  await deleteBoard(board.id);
  const history = await getTaskHistory(item.id);
  expect(history.find((h) => h.eventType === "MOVED")).toMatchObject({
    oldValue: { boardId: board.id, columnId: board.columns[0].id, position: 0 },
    newValue: { boardId: board.id, columnId: done.id, position: 0 },
  });
  expect(history.find((h) => h.eventType === "BOARD_REMOVED")?.oldValue).toMatchObject({
    column: "Review",
  });
  expect(history.filter((h) => h.eventType === "STATUS_CHANGED")).toHaveLength(2);
});

it("updates the version and history when deleting an assignee", async () => {
  const assignee = await user("assignee");
  const task = await createBacklogTask("Review", "", "LOW", "OPEN", assignee.id);
  await deleteUser(assignee.id);
  const updated = await prisma.task.findUniqueOrThrow({ where: { id: task.id } });
  expect(updated.assigneeId).toBeNull();
  expect(updated.version).toBe(task.version + 1);
  expect(
    (await getTaskHistory(task.id)).find((h) => h.eventType === "ASSIGNEE_CHANGED" && !h.newValue)
  ).toMatchObject({ oldValue: { id: assignee.id, username: "assignee" } });
});
