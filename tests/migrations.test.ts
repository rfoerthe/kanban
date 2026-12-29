import { createClient } from "@libsql/client";
import { execFileSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { migrate } from "../scripts/migrations";

let directory: string;
let client: ReturnType<typeof createClient>;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "kanban-migrations-"));
  client = createClient({ url: "file:" + join(directory, "fixture.db") });
});
afterEach(async () => {
  client.close();
  await rm(directory, { recursive: true, force: true });
});

async function legacy(count: number) {
  const root = join(directory, "sql");
  const names = (await readdir("prisma/migrations")).filter((n) => /^\d/.test(n)).sort();
  for (const name of names.slice(0, count)) {
    await cp(join("prisma/migrations", name), join(root, name), { recursive: true });
  }
  await migrate(client, root);
  await client.execute("UPDATE _prisma_migrations SET checksum = migration_name");
  return root;
}

it("runs once and refuses changes to applied files", async () => {
  const applied = await migrate(client);
  expect(applied.length).toBeGreaterThanOrEqual(6);
  expect(await migrate(client)).toEqual([]);
  await client.execute("UPDATE _prisma_migrations SET checksum = 'changed'");
  await expect(migrate(client)).rejects.toThrow("checksum mismatch");
});

it("preserves task history when rebuilding a legacy parent table", async () => {
  await legacy(4);
  await client.executeMultiple(`
    INSERT INTO Board (id,title,updatedAt) VALUES ('b','Board',CURRENT_TIMESTAMP);
    INSERT INTO "Column" (id,title,boardId) VALUES ('c','To Do','b');
    INSERT INTO Task (id,title,columnId,updatedAt) VALUES ('t','Test','c',CURRENT_TIMESTAMP);
    INSERT INTO TaskHistory (id,taskId,username,changeType) VALUES ('event','t','first','Task created');
  `);
  await migrate(client);
  expect((await client.execute("SELECT id FROM TaskHistory")).rows[0].id).toBe("event");
  expect((await client.execute("PRAGMA foreign_key_check")).rows).toHaveLength(0);
});

it("adopts the known missing ledger entry without overwriting existing status", async () => {
  await legacy(5);
  await client.execute("DELETE FROM _prisma_migrations WHERE migration_name LIKE '20260417100000%'");
  await client.execute("INSERT INTO Task (id,title,status,updatedAt) VALUES ('t','Test','DONE',CURRENT_TIMESTAMP)");
  await migrate(client);
  const task = (await client.execute("SELECT status, columnId FROM Task")).rows[0];
  expect(task.status).toBe("DONE");
  expect(task.columnId).toBeNull();
  expect((await client.execute("SELECT * FROM _prisma_migrations WHERE length(checksum) <> 64")).rows).toHaveLength(0);
});

it("fails closed on a partially applied status migration", async () => {
  await legacy(4);
  await client.execute("ALTER TABLE Task ADD COLUMN status TEXT");
  await expect(migrate(client)).rejects.toThrow("Partial Task status");
});

it("rolls back both SQL and bookkeeping on failure", async () => {
  const root = await legacy(1);
  const dir = join(root, "broken");
  await mkdir(dir);
  await writeFile(join(dir, "migration.sql"), "CREATE TABLE transient(id TEXT);\nINVALID SQL;");
  await expect(migrate(client, root)).rejects.toThrow();
  expect((await client.execute("PRAGMA table_info('transient')")).rows).toHaveLength(0);
  expect((await client.execute("SELECT * FROM _prisma_migrations")).rows).toHaveLength(1);
});

it("refuses a second seed and prevents seeding in production", async () => {
  const env = {
    ...process.env, TURSO_DATABASE_URL: "file:" + join(directory, "fixture.db"),
    SEED_ADMIN_PASSWORD: "a temporary test password",
  };
  await migrate(client);
  function seed(mode: "production" | "development") {
    execFileSync(process.execPath, ["--import", "tsx", "prisma/seed.ts"], {
      env: { ...env, NODE_ENV: mode }, stdio: "pipe",
    });
  }
  expect(() => seed("production")).toThrow(/local development/);
  seed("development");
  const id = (await client.execute("SELECT id FROM User")).rows[0].id;
  expect(() => seed("development")).toThrow(/empty database/);
  expect((await client.execute("SELECT id FROM User")).rows[0].id).toBe(id);
});
