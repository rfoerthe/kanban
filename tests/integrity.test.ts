import { beforeEach, expect, it } from "vitest";
import { prisma } from "@/lib/db/client";
import {
  createBoard,
  deleteBoard,
  createColumn,
  updateColumn,
  reorderColumns,
  deleteColumn,
} from "@/features/boards/actions";
import { getBoard } from "@/features/boards/queries";
import {
  createTask,
  deleteTask,
  moveTask,
  updateTask,
  createBacklogTask,
  assignTaskToBoard,
  unassignTaskFromBoard,
} from "@/features/tasks/actions";
import { previewTaskMove, previewColumnMove } from "@/features/boards/preview";
import { signIn, user } from "./fixtures";

beforeEach(async () => {
  await signIn(await user("admin", "ADMIN"));
});

async function list(columnId: string) {
  const tasks = await prisma.task.findMany({ where: { columnId }, orderBy: { position: "asc" } });
  expect(tasks.map((task) => task.position)).toEqual(tasks.map((_, i) => i));
  return tasks.map((task) => task.title);
}

it("preserves order across deletion, same-column and cross-column moves", async () => {
  const [todo, active] = (await createBoard("Project")).columns;
  const a = await createTask(todo.id, "A");
  const b = await createTask(todo.id, "B");
  const c = await createTask(todo.id, "C");
  expect(await list(todo.id)).toEqual(["A", "B", "C"]);
  await deleteTask(a.id, a.version);
  const moved = await moveTask(b.id, todo.id, 1, b.version);
  expect(await list(todo.id)).toEqual(["C", "B"]);
  await createTask(active.id, "D");
  await moveTask(c.id, active.id, 0, c.version);
  expect(await list(todo.id)).toEqual(["B"]);
  expect(await list(active.id)).toEqual(["C", "D"]);
  await moveTask(moved.id, active.id, 1, moved.version);
  expect(await list(active.id)).toEqual(["C", "B", "D"]);
  expect(await list(todo.id)).toEqual([]);
});

it("keeps unique gap-free column positions in both directions", async () => {
  const board = await createBoard("Project");
  const [a, b, c] = board.columns;
  await deleteColumn(a.id);
  await reorderColumns(b.id, 1);
  expect((await getBoard(board.id))!.columns.map((col) => col.id)).toEqual([c.id, b.id]);
  await reorderColumns(b.id, 0);
  await createColumn(board.id, "Review", "IN_PROGRESS");
  expect((await getBoard(board.id))!.columns.map(({ position }) => position)).toEqual([0, 1, 2]);
  await expect(reorderColumns(c.id, 3)).rejects.toThrow("Invalid column position");
});

it("derives completion from the column category, regardless of its title", async () => {
  const [todo, , done] = (await createBoard("Project")).columns;
  const task = await createTask(done.id, "Release");
  expect(task.status).toBe("DONE");
  expect(task.completedAt).toBeInstanceOf(Date);
  const reopened = await moveTask(task.id, todo.id, 0, task.version);
  expect(reopened).toMatchObject({ status: "OPEN", completedAt: null });
  await expect(updateTask(task.id, { status: "DONE" }, reopened.version)).rejects.toThrow(/Move/);
  const changed = await updateColumn(todo.id, "Shipped", "DONE");
  expect(changed.tasks[0].status).toBe("DONE");
  expect(changed.tasks[0].completedAt).toBeInstanceOf(Date);
  await expect(deleteColumn(todo.id)).rejects.toThrow("Move all tasks first.");
});

it("detaches without deleting tasks or losing a completed outcome", async () => {
  const board = await createBoard("Old board");
  const [todo, , done] = board.columns;
  const open = await createTask(todo.id, "Start");
  const finished = await createTask(done.id, "Finish");
  await deleteBoard(board.id);
  expect(await prisma.column.count()).toBe(0);
  expect(await prisma.task.count()).toBe(2);
  const remaining = await prisma.task.findUniqueOrThrow({ where: { id: finished.id } });
  expect(remaining).toMatchObject({ status: "DONE", columnId: null, position: 0 });
  expect(await prisma.taskHistory.count({ where: { taskId: open.id } })).toBe(2);
  const updated = await updateTask(remaining.id, { status: "CANCELLED" }, remaining.version);
  expect(updated?.completedAt).toBeNull();
});

it("keeps both boards consistent when transferring and unassigning", async () => {
  const a = await createBoard("One");
  const b = await createBoard("Two");
  const item = await createBacklogTask("From backlog");
  const onA = await assignTaskToBoard(item.id, a.id, item.version);
  await createTask(a.columns[0].id, "Other");
  await expect(moveTask(item.id, b.columns[0].id, 0, onA.version)).rejects.toThrow(/transfer/);
  const onB = await assignTaskToBoard(item.id, b.id, onA.version);
  expect(await list(a.columns[0].id)).toEqual(["Other"]);
  await createTask(b.columns[0].id, "Last");
  const back = await unassignTaskFromBoard(item.id, onB.version);
  expect(back).toMatchObject({ columnId: null, position: 0, status: "OPEN" });
  expect(await list(b.columns[0].id)).toEqual(["Last"]);
});

it("detects stale edits, and rolls back an invalid move including position shifts", async () => {
  const [column] = (await createBoard("One")).columns;
  const task = await createTask(column.id, "Original");
  const changes = await Promise.all(
    ["A", "B"].map((title) => updateTask(task.id, { title }, task.version))
  );
  expect(changes.filter(Boolean)).toHaveLength(1);
  expect(changes).toContain(null);
  const current = await prisma.task.findUniqueOrThrow({ where: { id: task.id } });
  expect(current.version).toBe(task.version + 1);
  await expect(deleteTask(task.id, task.version)).rejects.toThrow(/changed/);
  await expect(moveTask(task.id, column.id, 2, current.version)).rejects.toThrow(/position/);
  expect(await list(column.id)).toEqual([current.title]);
});

it("rolls back task creation and edits if writing history fails", async () => {
  const task = await createBacklogTask("Before");
  await prisma.$executeRawUnsafe(
    "CREATE TRIGGER fail_history BEFORE INSERT ON TaskHistory BEGIN SELECT RAISE(ABORT, 'no history'); END"
  );
  try {
    await expect(updateTask(task.id, { title: "After" }, task.version)).rejects.toThrow();
    await expect(createBacklogTask("Never saved")).rejects.toThrow();
    expect(await prisma.task.count()).toBe(1);
    expect((await prisma.task.findFirstOrThrow()).title).toBe("Before");
  } finally {
    await prisma.$executeRawUnsafe("DROP TRIGGER fail_history");
  }
});

it("enforces domain checks on direct database writes", async () => {
  const [column] = (await createBoard("One")).columns;
  await createTask(column.id, "First");
  await expect(
    prisma.task.create({ data: { title: "Collision", columnId: column.id } })
  ).rejects.toThrow();
  await expect(prisma.$executeRaw`UPDATE Task SET priority = 'INVALID'`).rejects.toThrow();
  await expect(prisma.$executeRaw`UPDATE Task SET status = 'DONE'`).rejects.toThrow();
  await expect(prisma.$executeRaw`UPDATE User SET role = 'CUSTOM'`).rejects.toThrow();
});

it("keeps drag previews isolated so cancellation needs no server write", async () => {
  const board = await createBoard("Draft");
  const [a, b] = board.columns;
  const card = await createTask(a.id, "Card");
  const original = (await getBoard(board.id))!;
  const preview = previewTaskMove(original, card.id, b.id, 0);
  expect(preview.columns[1].tasks[0].columnId).toBe(b.id);
  expect(previewColumnMove(original, a.id, 1).columns[0].id).toBe(b.id);
  expect(original).toEqual(await getBoard(board.id));
  expect(original.columns[0].tasks[0].columnId).toBe(a.id);
});

it("serializes concurrent appends and preserves each item when reversing a list", async () => {
  const [column] = (await createBoard("Race")).columns;
  await Promise.all(Array.from({ length: 10 }, (_, i) => createTask(column.id, "Card " + i)));
  const before = await list(column.id);
  expect(new Set(before).size).toBe(10);
  const items = await prisma.task.findMany({
    where: { columnId: column.id },
    orderBy: { position: "asc" },
  });
  for (const task of items) await moveTask(task.id, column.id, 0, task.version);
  expect(await list(column.id)).toEqual(before.reverse());
});
