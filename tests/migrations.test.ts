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
  await client.execute(
    "UPDATE _prisma_migrations SET checksum = migration_name WHERE migration_name < '20261229'"
  );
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
  await client.execute(
    "DELETE FROM _prisma_migrations WHERE migration_name LIKE '20260417100000%'"
  );
  await client.execute(
    "INSERT INTO Task (id,title,status,updatedAt) VALUES ('t','Test','DONE',CURRENT_TIMESTAMP)"
  );
  await migrate(client);
  const task = (await client.execute("SELECT status, columnId FROM Task")).rows[0];
  expect(task.status).toBe("DONE");
  expect(task.columnId).toBeNull();
  expect(
    (await client.execute("SELECT * FROM _prisma_migrations WHERE length(checksum) <> 64")).rows
  ).toHaveLength(0);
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
    ...process.env,
    TURSO_DATABASE_URL: "file:" + join(directory, "fixture.db"),
    SEED_ADMIN_PASSWORD: "a temporary test password",
  };
  await migrate(client);
  function seed(mode: "production" | "development") {
    execFileSync(process.execPath, ["--import", "tsx", "prisma/seed.ts"], {
      env: { ...env, NODE_ENV: mode },
      stdio: "pipe",
    });
  }
  expect(() => seed("production")).toThrow(/local development/);
  seed("development");
  const id = (await client.execute("SELECT id FROM User")).rows[0].id;
  expect(() => seed("development")).toThrow(/empty database/);
  expect((await client.execute("SELECT id FROM User")).rows[0].id).toBe(id);
});

it("normalizes tied and sparse ranks while mapping legacy statuses", async () => {
  await legacy(6);
  await client.executeMultiple(`
    INSERT INTO Board (id,title,updatedAt) VALUES ('b','Board',CURRENT_TIMESTAMP);
    INSERT INTO "Column" (id,title,boardId,position) VALUES ('c','Done','b',3), ('d','Working','b',3);
    INSERT INTO Task (id,title,status,columnId,position,updatedAt) VALUES
      ('a','A','NEW','c',9,CURRENT_TIMESTAMP), ('b','B','PLANNED','c',9,CURRENT_TIMESTAMP),
      ('c','C','REVOKED',NULL,4,CURRENT_TIMESTAMP), ('d','D','PLANNED',NULL,5,CURRENT_TIMESTAMP);
  `);
  await migrate(client);
  const items = (await client.execute("SELECT status,position FROM Task ORDER BY id")).rows;
  expect(items.map((item) => [item.status, item.position])).toEqual([
    ["DONE", 0],
    ["DONE", 1],
    ["CANCELLED", 0],
    ["OPEN", 0],
  ]);
  const columns = (await client.execute("SELECT position FROM [Column] ORDER BY id")).rows;
  expect(columns.map((c) => c.position)).toEqual([0, 1]);
});

it("keeps historical text and never guesses the actor ID of a legacy event", async () => {
  await legacy(7);
  await client.executeMultiple(`
    INSERT INTO Task (id,title,updatedAt) VALUES ('t','Test',CURRENT_TIMESTAMP);
    INSERT INTO User (id,firstName,lastName,username,passwordHash) VALUES ('u','A','B','example','unused');
    INSERT INTO TaskHistory (id,taskId,username,changeType,detail)
       VALUES ('h','t','example','Priority changed','LOW → HIGH'),
              ('i','t','example','Custom action','old details');
  `);
  await migrate(client);
  const events = (await client.execute("SELECT * FROM TaskHistory ORDER BY id")).rows;
  expect(events[0]).toMatchObject({
    actorId: null,
    actorName: "example",
    eventType: "PRIORITY_CHANGED",
    legacyDetail: "LOW → HIGH",
  });
  expect(events[1]).toMatchObject({
    eventType: "LEGACY",
    legacyType: "Custom action",
    legacyDetail: "old details",
  });
});

it("retains live and revoked sessions, task history and assignments through the release migrations", async () => {
  await legacy(8);
  await client.executeMultiple(`
    INSERT INTO User (id,firstName,lastName,username,passwordHash) VALUES ('u','A','B','example','unused');
    INSERT INTO Session (id,tokenHash,userId,expiresAt,revokedAt) VALUES
      ('a','token-a','u','2028-01-01',NULL), ('b','token-b','u','2028-01-01','2026-01-01');
    INSERT INTO Board (id,title,updatedAt) VALUES ('b','Board',CURRENT_TIMESTAMP);
    INSERT INTO "Column" (id,title,boardId) VALUES ('c','Review','b');
    INSERT INTO Task (id,title,columnId,version,updatedAt) VALUES ('t','Test','c',9,CURRENT_TIMESTAMP);
    INSERT INTO TaskHistory (id, taskId, actorName, actorId, eventType, newValue)
      VALUES ('h', 't', 'example', 'u', 'TITLE_CHANGED', '"Test"');
  `);
  await migrate(client);
  const sessions = (
    await client.execute("SELECT id,tokenHash,userId,revokedAt FROM Session ORDER BY id")
  ).rows;
  expect(sessions).toHaveLength(2);
  expect(sessions[0]).toMatchObject({ tokenHash: "token-a", userId: "u", revokedAt: null });
  expect(sessions[1]).toMatchObject({ tokenHash: "token-b", userId: "u", revokedAt: "2026-01-01" });
  expect((await client.execute("SELECT visibility FROM Board")).rows[0].visibility).toBe("TEAM");
  expect(
    (await client.execute("SELECT version, columnId, archivedAt FROM Task")).rows[0]
  ).toMatchObject({ version: 9, columnId: "c", archivedAt: null });
  expect((await client.execute("SELECT actorId,newValue FROM TaskHistory")).rows[0]).toMatchObject({
    actorId: "u",
    newValue: '"Test"',
  });
  expect((await client.execute("PRAGMA index_list('Session')")).rows.map((r) => r.name)).toContain(
    "Session_tokenHash_key"
  );
  expect(await migrate(client)).toEqual([]);
});

it("serializes concurrent migration claims without duplicating ledger entries", async () => {
  const other = createClient({ url: "file:" + join(directory, "fixture.db") });
  try {
    const attempts = await Promise.allSettled([migrate(client), migrate(other)]);
    expect(attempts.some((result) => result.status === "fulfilled")).toBe(true);
    expect(await migrate(client)).toEqual([]);
    const duplicates = await client.execute(
      "SELECT migration_name FROM _prisma_migrations GROUP BY migration_name HAVING COUNT(*) > 1"
    );
    expect(duplicates.rows).toHaveLength(0);
    expect((await client.execute("PRAGMA foreign_key_check")).rows).toHaveLength(0);
  } finally {
    other.close();
  }
});

it("can bootstrap a blank installation once, without demo content or account resets", async () => {
  await migrate(client);
  const env = {
    ...process.env,
    TURSO_DATABASE_URL: "file:" + join(directory, "fixture.db"),
    ADMIN_PASSWORD: "a temporary bootstrap password",
    ADMIN_USERNAME: "bootstrap",
  };
  function bootstrap() {
    execFileSync(process.execPath, ["--import", "tsx", "scripts/bootstrap-admin.ts"], {
      env,
      stdio: "pipe",
    });
  }
  bootstrap();
  const first = (await client.execute("SELECT id,role FROM User")).rows[0];
  expect(first.role).toBe("ADMIN");
  expect(() => bootstrap()).toThrow(/empty user table/);
  expect((await client.execute("SELECT id FROM User")).rows[0].id).toBe(first.id);
  expect((await client.execute("SELECT count(*) n FROM Board")).rows[0].n).toBe(0);
});

it("never marks a modified migration as applied during legacy recovery", async () => {
  const root = await legacy(5);
  const name = "20260417100000_add_task_status_and_optional_column";
  await client.execute({
    sql: "DELETE FROM _prisma_migrations WHERE migration_name = ?",
    args: [name],
  });
  await writeFile(join(root, name, "migration.sql"), "SELECT 1;");
  await expect(migrate(client, root)).rejects.toThrow(/modified historical/);
  expect((await client.execute("SELECT id FROM _prisma_migrations")).rows).toHaveLength(4);
});

it("upgrades the phase-five schema without inventing timestamps, publishing archives or renumbering twice", async () => {
  await legacy(10);
  await client.executeMultiple(`
 INSERT INTO User(id,username,firstName,lastName,passwordHash) VALUES('u','author','Ada','Example','x');
 INSERT INTO Board(id,title,visibility,accessVersion,updatedAt) VALUES('b','Private','RESTRICTED',8,CURRENT_TIMESTAMP);
 INSERT INTO BoardMember(boardId,userId,role) VALUES('b','u','EDITOR');
 INSERT INTO "Column"(id,title,category,boardId) VALUES('c','Working','IN_PROGRESS','b');
 INSERT INTO Task(id,title,createdAt,updatedAt,columnId,position,archivedAt,adminOnly) VALUES
 ('first','Working','2025-01-01',CURRENT_TIMESTAMP,'c',0,NULL,0),
 ('second','Archive','2025-01-02',CURRENT_TIMESTAMP,'c',NULL,CURRENT_TIMESTAMP,0),
 ('third','Hidden','2025-01-03',CURRENT_TIMESTAMP,NULL,0,NULL,1);
 INSERT INTO Label(id,name,nameKey,scope,color) VALUES('l','Label','label','board:b','ROSE');
 INSERT INTO TaskLabel(taskId,labelId) VALUES('second','l');
 INSERT INTO TaskComment(id,taskId,authorId,authorName,body,updatedAt) VALUES('comment','second','u','author','Old note',CURRENT_TIMESTAMP);
 INSERT INTO TaskHistory(id,taskId,actorId,actorName,eventType) VALUES('event','second','u','author','COMMENT_ADDED');
 `);
  await migrate(client);
  expect(
    (await client.execute("SELECT id,visibility,accessVersion,wipGroups FROM Board")).rows[0]
  ).toMatchObject({ id: "b", visibility: "RESTRICTED", accessVersion: 8, wipGroups: null });
  expect((await client.execute("SELECT * FROM BoardMember")).rows[0]).toMatchObject({
    role: "EDITOR",
    userId: "u",
  });
  expect(
    (await client.execute("SELECT COUNT(*) AS n FROM Task WHERE startedAt IS NOT NULL")).rows[0].n
  ).toBe(0);
  expect(
    (await client.execute("SELECT category,startedAt FROM StageVisit WHERE taskId='first'")).rows[0]
  ).toMatchObject({ category: "IN_PROGRESS", startedAt: null });
  expect(
    (await client.execute("SELECT COUNT(*) AS n FROM StageVisit WHERE taskId='second'")).rows[0].n
  ).toBe(0);
  expect(
    (await client.execute("SELECT adminOnly FROM Task WHERE id='third'")).rows[0].adminOnly
  ).toBe(1);
  expect(
    (await client.execute("SELECT archivedAt,position FROM Task WHERE id='second'")).rows[0]
      .position
  ).toBeNull();
  expect((await client.execute("SELECT body FROM TaskComment")).rows[0].body).toBe("Old note");
  expect((await client.execute("SELECT taskId FROM TaskLabel")).rows[0].taskId).toBe("second");
  expect((await client.execute("SELECT actorId FROM TaskHistory")).rows[0].actorId).toBe("u");
  expect(
    (await client.execute("SELECT taskId FROM Ticket ORDER BY number")).rows.map((r) => r.taskId)
  ).toEqual(["first", "second", "third"]);
  await client.execute(
    "INSERT INTO Task(id,title,updatedAt) VALUES ('fourth','Unplaced',CURRENT_TIMESTAMP)"
  );
  expect(
    (await client.execute("SELECT number FROM Ticket WHERE taskId='fourth'")).rows[0].number
  ).toBe(4);
  expect((await client.execute("PRAGMA foreign_key_check")).rows).toHaveLength(0);
  expect(await migrate(client)).toEqual([]);
});
