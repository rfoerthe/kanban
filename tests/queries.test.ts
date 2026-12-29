import { expect, it } from "vitest";
import { prisma } from "@/lib/db/client";
import { signIn, user } from "./fixtures";
import { getBoard, getBoardSummaries } from "@/features/boards/queries";
import { createBoard } from "@/features/boards/actions";
import { getTaskDetail, getTaskPage } from "@/features/tasks/queries";
import { createBacklogTask, createTask } from "@/features/tasks/actions";
import { pageSize, parseFilters, taskPageUrl } from "@/features/tasks/filters";
import { safeDestination } from "@/features/auth/pages";

it("returns public summaries and fetches details only for the selected board", async () => {
  await signIn(await user("admin", "ADMIN"));
  const board = await createBoard("Work");
  await createBoard("Other");
  const task = await createTask(board.columns[0].id, "Ticket");
  const summaries = await getBoardSummaries();
  expect(summaries).toHaveLength(2);
  expect(summaries[0]).not.toHaveProperty("columns");
  expect((await getBoard(board.id))?.columns[0].tasks[0].id).toBe(task.id);
  expect(await getBoard("invalid?")).toBeNull();
  const details = await getTaskDetail(task.id);
  expect(details?.history[0].eventType).toBe("CREATED");
  expect(details?.column?.board.title).toBe("Work");
  expect(await getTaskDetail("missing")).toBeNull();
});

it("combines status, board, assignee, priority and text filters server-side", async () => {
  const account = await user("admin", "ADMIN");
  await signIn(account);
  const board = await createBoard("Work");
  const planned = await createTask(
    board.columns[1].id,
    "Scope",
    "Review proposal",
    "HIGH",
    account.id
  );
  await createTask(board.columns[2].id, "Scope", "", "LOW");
  await createBacklogTask("Scope", "", "HIGH");
  const result = await getTaskPage(
    parseFilters({
      board: board.id,
      priority: "HIGH",
      status: "PLANNED",
      q: "proposal",
      assignee: "me",
    })
  );
  expect(result.total).toBe(1);
  expect(result.tasks[0].id).toBe(planned.id);
  expect(result.tasks[0].assignee).not.toHaveProperty("passwordHash");
  expect((await getTaskPage(parseFilters({ board: "none", status: "PLANNED" }))).total).toBe(0);
  expect((await getTaskPage(parseFilters({ board: "none", assignee: "none" }))).total).toBe(1);
});

it("uses a stable tie breaker, clamps pages and round-trips search text", async () => {
  await signIn(await user("me"));
  await prisma.task.createMany({
    data: Array.from({ length: pageSize + 4 }, (_, n) => ({
      title: "Test & review " + n,
      createdAt: new Date("2026-01-01"),
    })),
  });
  const a = await getTaskPage(parseFilters({}));
  const b = await getTaskPage(parseFilters({ page: "99" }));
  expect(a.tasks).toHaveLength(pageSize);
  expect(b.page).toBe(2);
  expect(b.tasks).toHaveLength(4);
  expect(new Set([...a.tasks, ...b.tasks].map((t) => t.id)).size).toBe(pageSize + 4);
  const filters = parseFilters({ q: "Test & review", page: "-1", priority: "unknown" });
  expect(filters.page).toBe(1);
  expect(filters.priority).toBeUndefined();
  expect(taskPageUrl(filters, 2)).toBe("/tasks?q=Test+%26+review&page=2");
});

it("protects the query layer and restricts login return targets", async () => {
  await expect(getTaskPage(parseFilters({}))).rejects.toThrow("Unauthorized");
  await expect(getBoardSummaries()).rejects.toThrow("Unauthorized");
  await expect(getTaskDetail("id")).rejects.toThrow("Unauthorized");
  expect(safeDestination("/tasks?view=archive&page=2")).toBe("/tasks?view=archive&page=2");
  expect(safeDestination("/tasks/task-1")).toBe("/tasks/task-1");
  for (const value of ["//example.org", "https://example.org", "/login", "/boards/..", ["other"]]) {
    expect(safeDestination(value)).toBe("/boards");
  }
});
