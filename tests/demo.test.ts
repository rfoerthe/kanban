import { existsSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import type { Client } from "@libsql/client";
import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import { build, prefix, tables } from "../scripts/demo/build";
import { calendar } from "../scripts/demo/calendar";
import { people, readContent } from "../scripts/demo/content";
import type { Content } from "../scripts/demo/content";
import { addPasswords, databaseConfig, passwords, readEnv } from "../scripts/demo/credentials";
import { conflicts, inspect, load, remove, schemaDifference } from "../scripts/demo/store";
import { hashPassword } from "@/features/auth/password";
import { authenticate } from "@/features/auth/service";
import { maintain } from "@/features/automation/jobs";
import { getBoardSummaries } from "@/features/boards/queries";
import { inbox } from "@/features/collaboration/queries";
import { day } from "@/features/reports/metrics";
import { report } from "@/features/reports/queries";
import { postComment } from "@/features/tasks/comments";
import { attachLabel } from "@/features/tasks/labels";
import { addTask, editTask, placeTask } from "@/features/tasks/service";
import { changeTool, uploadFile } from "@/features/tasks/tools";
import type { TaskTool } from "@/features/tasks/tools-schema";
import { prisma } from "@/lib/db/client";
import { signIn, user } from "./fixtures";

const directory = mkdtempSync(join(tmpdir(), "kanban-demo-"));
const password = "one-password-for-this-test";
let content: Content;
let hash: string;
let db: Client;

beforeAll(async () => {
  content = await readContent();
  hash = await hashPassword(password);
  db = createClient({ url: process.env.TURSO_DATABASE_URL! });
});
afterAll(() => {
  db.close();
  rmSync(directory, { recursive: true, force: true });
});

// The shared setup clears everything else.
afterEach(() => prisma.team.deleteMany());

const rowsFor = (source: Content, now?: Date) =>
  build(source, new Map(people(source).map(({ username }) => [username, hash])), now);

async function dump() {
  const names = await db.execute(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
  );
  const entries = names.rows.map(async ({ name }) => {
    const { rows } = await db.execute(`SELECT * FROM "${String(name)}" ORDER BY 1, 2`);
    return [String(name), JSON.stringify(rows)] as const;
  });
  return new Map(await Promise.all(entries));
}

it("builds a consistent history for every weekday and time of day", () => {
  const start = Date.UTC(2027, 11, 27);
  for (let step = 0; step < 14; step++) {
    // Eleven hours apart, so that nights, weekends and a change of year are included.
    const now = new Date(start + step * 11 * 3_600_000 + 60_000);
    // Work of the current day may not reach beyond the time of loading.
    expect(calendar(now).moment(0, 0.99) <= now).toBe(true);
    const rows = rowsFor(content, now);
    for (const table of tables) {
      const planned = ["dueDate", "plannedAt", "repeatAt"];
      for (const row of rows[table])
        for (const [column, value] of Object.entries(row))
          if (/(At|start|end|enteredAt)$/.test(column) && !planned.includes(column) && value)
            expect(new Date(String(value)) <= now, `${table}.${column} ${value}`).toBe(true);
      const ids = rows[table].flatMap((row) => (row.id ? [row.id] : []));
      expect(new Set(ids).size, table).toBe(ids.length);
    }

    const visits = Map.groupBy(rows.StageVisit, (visit) => visit.taskId);
    for (const task of rows.Task) {
      const stages = visits.get(task.id)!;
      expect(stages[0].enteredAt).toBe(task.createdAt);
      stages.slice(1).forEach((s, index) => expect(s.enteredAt).toBe(stages[index].leftAt));
      expect(stages.at(-1)!.leftAt).toBe(task.archivedAt);
      expect(stages.at(-1)!.columnId).toBe(task.columnId);
    }
    const cards = rows.Task.filter((task) => task.columnId && !task.archivedAt);
    for (const column of Map.groupBy(cards, (task) => task.columnId).values())
      expect(column.map((task) => Number(task.position)).sort((a, b) => a - b)).toEqual(
        column.map((_, index) => index)
      );
  }
});

it("records the same rows as the application", async () => {
  const demo = join(directory, "contract");
  const flow = `
teams: { crew: EDITOR }
owner: anna.berg
archiveDays: 2
columns:
  - { title: Open, category: TODO }
  - { title: Doing, category: IN_PROGRESS, waiting: true }
  - { title: Done, category: DONE }
labels: { Bug: ROSE }
`;
  await mkdir(join(demo, "boards"), { recursive: true });
  await writeFile(
    join(demo, "teams.yaml"),
    `- id: crew
  title: Crew
  people:
    - { firstName: Anna, lastName: Berg, username: anna.berg, job: Lead }
    - { firstName: Ben, lastName: Kurz, username: ben.kurz, job: Developer }
    - { firstName: Cora, lastName: Lang, username: cora.lang, job: Developer }
`
  );
  await writeFile(
    join(demo, "boards/left.yaml"),
    `title: Left${flow}
tasks:
  - id: main
    title: Main
    description: Text
    project: Project
    priority: HIGH
    assignee: ben.kurz
    people: [cora.lang]
    labels: [Bug]
    created: -6
    planned: 5
    due: 30
    estimate: 60
    fields: { Customer: Example }
    checklist: [One, Two]
    depends: [first]
    flow: [[-5, Doing], [-2, Done]]
    blocked: [{ from: -4, to: -3, reason: Waiting }]
    time: [{ on: -4, minutes: 30, note: Work }]
    attachments: [{ name: note.txt, on: -3, content: Hello }]
    comments: [{ by: anna.berg, on: -3, text: "@ben.kurz please check" }]
  - id: first
    title: First
    description: Text
    created: -12
    flow: [[-9, Doing], [-7, Done]]
  - id: open
    title: Open
    description: Text
    assignee: ben.kurz
    created: -7
    blocked: [{ from: -2, reason: Unclear }]
`
  );
  await writeFile(join(demo, "boards/right.yaml"), `title: Right${flow}\ntasks: []\n`);
  await writeFile(join(demo, "backlog.yaml"), "[]\n");

  // Reminders depend on the real date, so stay close to it. The weekday has to be fixed.
  const now = new Date();
  now.setUTCHours(12, 0, 0, 0);
  if (now > new Date()) now.setUTCDate(now.getUTCDate() - 1);
  while (now.getUTCDay() !== 3) now.setUTCDate(now.getUTCDate() - 1);
  const small = await readContent(demo);
  await load(db, rowsFor(small, now));

  const right = prefix + "right";
  const related = { orderBy: { id: "asc" } } as const;
  const read = (id: string) =>
    prisma.task.findUniqueOrThrow({
      where: { id },
      include: {
        history: related,
        stages: related,
        blocks: related,
        checklist: related,
        workLogs: related,
        attachments: related,
        comments: related,
        notices: related,
        people: true,
        labels: true,
        links: true,
      },
    });
  // Names, order and content count. Only identifiers and times may differ.
  const comparable = async (id: string) =>
    JSON.parse(JSON.stringify(await read(id)), (key, value: unknown) => {
      if (key === "commentId" || key === "targetId") return "id";
      if (/^(id|taskId|createdAt|updatedAt)$/.test(key)) return undefined;
      if (typeof value !== "string") return value;
      return /^\d{4}-\d\d-\d\dT(?!00:00:00)/.test(value)
        ? "time"
        : value.replace(prefix + "left", right).replace(/^Left$/, "Right");
    });
  const loaded = {
    main: await comparable(prefix + "left-card-main"),
    first: await comparable(prefix + "left-card-first"),
    open: await comparable(prefix + "left-card-open"),
  };

  // Repeat the same steps on the other board, this time as people would.
  const [anna, ben, cora] = await Promise.all(
    ["anna.berg", "ben.kurz", "cora.lang"].map((username) =>
      prisma.user.findUniqueOrThrow({ where: { username } })
    )
  );
  type Account = typeof anna;
  const column = (number: number) => `${right}-column-${number}`;
  const version = async (id: string) =>
    (await prisma.task.findUniqueOrThrow({ where: { id } })).version;
  const tool = async (actor: Account, id: string, change: TaskTool) =>
    changeTool(actor, id, await version(id), change);
  const move = async (actor: Account, id: string, target: number) => {
    const columnId = column(target);
    const position = await prisma.task.count({ where: { columnId, archivedAt: null } });
    return placeTask(actor, id, await version(id), { columnId, position });
  };
  const fresh = { description: "Text", assigneeId: null, dueDate: null };

  const first = await addTask(anna, column(1), { ...fresh, title: "First", priority: "MEDIUM" });
  await move(anna, first.id, 2);
  await move(anna, first.id, 3);
  const dueDate = calendar(now).date(30).toISOString().slice(0, 10);
  const open = await addTask(anna, column(1), {
    ...fresh,
    title: "Open",
    priority: "MEDIUM",
    assigneeId: ben.id,
  });
  const main = await addTask(anna, column(1), {
    ...fresh,
    title: "Main",
    priority: "HIGH",
    dueDate,
  });
  await tool(anna, main.id, {
    type: "details",
    data: {
      plannedAt: calendar(now).date(5).toISOString().slice(0, 10),
      estimate: 60,
      fields: [{ name: "Customer", value: "Example" }],
      project: "Project",
      repeatDays: null,
      repeatAt: null,
      template: false,
    },
  });
  await attachLabel(anna, main.id, await version(main.id), { name: "Bug", color: "ROSE" });
  await tool(anna, main.id, {
    type: "link",
    kind: "DEPENDS",
    targetId: first.id,
    remove: false,
  });
  await tool(anna, main.id, { type: "check-add", title: "One" });
  await tool(anna, main.id, { type: "check-add", title: "Two" });
  await editTask(ben, main.id, await version(main.id), { assigneeId: ben.id });
  await tool(ben, main.id, { type: "assign", userId: cora.id, remove: false });
  await move(ben, main.id, 2);
  await maintain(new Date(Date.now() + 3 * day));
  const items = await prisma.checklistItem.findMany({
    where: { taskId: main.id },
    orderBy: { id: "asc" },
  });
  await tool(ben, main.id, { type: "check", id: items[0].id, done: true });
  await tool(ben, main.id, { type: "time", minutes: 30, note: "Work" });
  await tool(ben, main.id, { type: "block", reason: "Waiting" });
  await tool(ben, main.id, { type: "block", reason: null });
  await tool(ben, main.id, { type: "check", id: items[1].id, done: true });
  await postComment(anna, main.id, "@ben.kurz please check");
  await uploadFile(ben, main.id, await version(main.id), new File(["Hello"], "note.txt"));
  await tool(ben, open.id, { type: "block", reason: "Unclear" });
  await move(ben, main.id, 3);

  for (const [name, { id }] of Object.entries({ main, first, open })) {
    const actual = loaded[name as keyof typeof loaded];
    for (const notice of actual.notices) notice.readAt = null;
    expect(actual, name).toEqual(await comparable(id));
  }
  await remove(db);
});

it("loads teams, boards and sign-ins that work in the application", async () => {
  await user("admin", "ADMIN");
  const now = new Date();
  await load(db, rowsFor(content, now));

  const visible: Record<string, string[]> = {
    "katharina.vogt": ["release", "strategie", "umsetzung", "wartung"],
    "lea.hoffmann": ["backend", "frontend", "release", "umsetzung", "wartung"],
  };
  for (const [username, boards] of Object.entries(visible)) {
    expect(await authenticate(username, password)).toMatchObject({ success: true });
    const summaries = await getBoardSummaries();
    expect(summaries.map(({ id }) => id.slice(prefix.length)).sort()).toEqual(boards);
    expect(summaries.some((board) => board.favorite)).toBe(true);
    const { messages } = await inbox();
    expect(messages.some((message) => !message.readAt)).toBe(true);
  }
  expect(await authenticate("lea.hoffmann", password + "x")).toMatchObject({ success: false });

  const lead = await prisma.user.findUniqueOrThrow({ where: { username: "andreas.falk" } });
  for (const board of content.boards.filter((b) => b.id !== "strategie")) {
    const data = await report(lead, { board: prefix + board.id, days: "90" }, now);
    expect(data!.metrics.wip, board.id).toBeGreaterThan(3);
    expect(data!.metrics.throughput, board.id).toBeGreaterThan(3);
    expect(data!.metrics.median, board.id).toBeGreaterThan(1);
  }
  // The numbers replaced all references, and nothing is overdue for the maintenance job.
  const texts = await prisma.task.findMany({ select: { description: true } });
  expect(texts.filter(({ description }) => description?.includes("{{kan:"))).toEqual([]);
  expect(texts.some(({ description }) => /KAN-\d+/.test(description ?? ""))).toBe(true);
  expect(await maintain(now)).toMatchObject({ created: 0, archived: 0, failed: 0 });
});

it("adds, replaces and removes only its own records", async () => {
  const admin = await user("admin", "ADMIN");
  await signIn(admin);
  await prisma.team.create({
    data: { title: "Existing", members: { create: { userId: admin.id } } },
  });
  const board = await prisma.board.create({
    data: { title: "Existing", columns: { create: { title: "Open", position: 0 } } },
    include: { columns: true },
  });
  await addTask(admin, board.columns[0].id, {
    title: "Existing card",
    description: null,
    priority: "LOW",
    assigneeId: admin.id,
  });
  const idea = await addTask(admin, null, {
    title: "Existing idea",
    description: null,
    priority: "LOW",
    assigneeId: null,
  });
  expect(await conflicts(db, content)).toEqual([]);
  const before = await dump();
  const rows = rowsFor(content);

  await load(db, rows);
  const loaded = await inspect(db);
  expect(loaded).toMatchObject({ admins: 1, addedTasks: 0, addedComments: 0 });
  expect(loaded.tasks).toBe(rows.Task.length + 2);
  const backlog = await prisma.task.findMany({
    where: { columnId: null },
    orderBy: { backlogRank: "asc" },
    select: { id: true, backlogRank: true },
  });
  expect(backlog[0].id).toBe(idea.id);
  expect(new Set(backlog.map((item) => item.backlogRank)).size).toBe(content.backlog.length + 1);

  // Loading twice fails as a whole.
  const complete = await dump();
  await expect(load(db, rows)).rejects.toThrow();
  expect(await dump()).toEqual(complete);

  // People went on working with the demo boards. Starting over removes that too.
  const column = await prisma.column.findFirstOrThrow({
    where: { boardId: prefix + "release" },
    orderBy: { position: "asc" },
  });
  const added = await addTask(admin, column.id, {
    title: "Added later",
    description: null,
    priority: "LOW",
    assigneeId: null,
  });
  await postComment(admin, added.id, "Added later");
  expect(await inspect(db)).toMatchObject({ addedTasks: 1, addedComments: 1 });
  await load(db, rows, true);
  expect(await inspect(db)).toMatchObject({ ...loaded, addedTasks: 0, addedComments: 0 });

  await remove(db);
  const after = await dump();
  expect((await inspect(db)).loaded).toBe(0);
  for (const [table, value] of after) {
    if (table === "Audit") continue;
    expect(value, table).not.toContain(prefix);
    if (table !== "Pulse") expect(value, table).toBe(before.get(table));
  }
});

it("reports names that are already taken", async () => {
  await user("lea.hoffmann");
  await prisma.team.create({ data: { title: "Frontend" } });
  expect(await conflicts(db, content)).toEqual(["lea.hoffmann", "Frontend"]);
  await expect(load(db, rowsFor(content))).rejects.toThrow();
  expect(await prisma.board.count()).toBe(0);
});

it("compares the schema of a database without changing it", async () => {
  expect(await schemaDifference(db)).toEqual({ missing: [], unknown: [] });
  const other = join(directory, "migrations");
  await mkdir(join(other, "29990101000000_future"), { recursive: true });
  const { missing, unknown } = await schemaDifference(db, other);
  expect(missing).toEqual(["29990101000000_future"]);
  expect(unknown.length).toBeGreaterThan(10);
  const empty = createClient({ url: "file:" + join(directory, "empty.db") });
  expect((await schemaDifference(empty)).missing.length).toBeGreaterThan(10);
  empty.close();
});

it("creates one password per person and keeps existing lines", async () => {
  const path = join(directory, ".env.test");
  const everyone = people(content);
  expect(await addPasswords(path, content, "# Intro\nTURSO_DATABASE_URL=\n")).toBe(everyone.length);
  expect(statSync(path).mode & 0o777).toBe(0o600);
  const text = await readFile(path, "utf8");
  expect(text.startsWith("# Intro\n")).toBe(true);
  const first = passwords(content, await readEnv(path));
  expect(new Set(first.values()).size).toBe(everyone.length);
  for (const value of first.values()) expect(value).toMatch(/^[A-Za-z2-9]{24}$/);
  expect(await addPasswords(path, content, "# Intro\n")).toBe(0);
  expect(await readFile(path, "utf8")).toBe(text);

  // A missing entry is added at the end, even without a final line break.
  const gap = text.replace(/DEMO_PASSWORD_LEA_HOFFMANN=.*\n/, "").trimEnd();
  await writeFile(path, gap);
  expect(await addPasswords(path, content, "# Intro\n")).toBe(1);
  expect((await readFile(path, "utf8")).startsWith(gap)).toBe(true);
  const second = passwords(content, await readEnv(path));
  expect(second.get("anna.berg")).toBeUndefined();
  expect(second.get("lea.hoffmann")).not.toBe(first.get("lea.hoffmann"));
  expect(second.get("jonas.reuter")).toBe(first.get("jonas.reuter"));

  expect(() => passwords(content, { DEMO_PASSWORD_LEA_HOFFMANN: "short" })).toThrow(
    "DEMO_PASSWORD_LEA_HOFFMANN"
  );
  expect(existsSync(join(directory, "missing"))).toBe(false);
  expect(await readEnv(join(directory, "missing"))).toEqual({});
});

it("accepts only the kind of database a command is made for", () => {
  const url = (value: string, token = "token") => ({
    TURSO_DATABASE_URL: value,
    TURSO_AUTH_TOKEN: token,
  });
  expect(databaseConfig(url("file:./dev.db"), false)).toEqual({ url: "file:./dev.db" });
  for (const value of ["libsql://kanban.turso.io", "https://kanban.turso.io", ""])
    expect(() => databaseConfig(url(value), false)).toThrow("local");
  expect(() => databaseConfig({ ...url("file:./dev.db"), NODE_ENV: "production" }, false)).toThrow(
    "local"
  );

  expect(databaseConfig(url("libsql://kanban.turso.io"), true)).toEqual({
    url: "libsql://kanban.turso.io",
    authToken: "token",
  });
  for (const env of [{}, url(""), url("libsql://kanban.turso.io", " ")])
    expect(databaseConfig(env, true)).toBeNull();
  for (const value of ["file:./dev.db", "http://localhost:8080", "libsql://a.io?authToken=x"])
    expect(() => databaseConfig(url(value), true)).toThrow("remote");
});

it("explains mistakes in the files", async () => {
  const broken = join(directory, "broken");
  await mkdir(join(broken, "boards"), { recursive: true });
  const source = join(process.cwd(), "prisma/demo");
  for (const file of ["teams.yaml", "backlog.yaml", "boards/release.yaml"])
    await writeFile(join(broken, file), await readFile(join(source, file)));
  // The other boards are missing, so every reference to them is a mistake.
  await expect(readContent(broken)).rejects.toThrow(
    "release › beta-3: unknown reference betrieb/auslieferung-beta-3"
  );
  const text = await readFile(join(source, "boards/release.yaml"), "utf8");
  await writeFile(join(broken, "boards/release.yaml"), text.replace("due: 5\n", "due: soon\n"));
  await expect(readContent(broken)).rejects.toThrow("boards/release.yaml › beta-3 › due: ");
});
