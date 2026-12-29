import { createHash, randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Client, InStatement } from "@libsql/client";

const statusMigration = "20260417100000_add_task_status_and_optional_column";
// The old runner used the directory name as checksum. Only accept those names
// for the exact SQL shipped before checksum verification was introduced.
const legacyChecksums: Record<string, string> = {
  "20260319214244_init": "f56f0bb5d45bb648d87ca7dadbe9a04a5f45a252037177dccf5eb7852dfddceb",
  "20260323000000_add_users": "4d1bbc350e22a4f4ae77b259ef4c4ef6f7b5a24f6c43cb82987bbe51aa92c4af",
  "20260324000000_add_task_history":
    "96f7983fd7fe9542fb23cdabf083420e933ae5fdefe22156272000a013dde32f",
  "20260417000000_add_task_assignee":
    "ccd973225e7ef4655572449a219dc9357a2704699abac6da4cb6a72f39bf0a1d",
  [statusMigration]: "4e2f1bc8793d76379dfa69ba51af878290329919efcc06bc33cc102460456fcb",
};

async function statusAlreadyApplied(db: Client) {
  const columns = (await db.execute("PRAGMA table_info('Task')")).rows;
  if (!columns.some((row) => row.name === "status")) return false;
  const keys = (await db.execute("PRAGMA foreign_key_list('Task')")).rows;
  const indexes = (await db.execute("PRAGMA index_list('Task')")).rows;
  const complete =
    columns.some((c) => c.name === "columnId" && c.notnull === 0) &&
    columns.some((c) => c.name === "status" && c.notnull === 1 && c.dflt_value === "'NEW'") &&
    [
      ["columnId", "Column"],
      ["assigneeId", "User"],
    ].every(([field, table]) =>
      keys.some((k) => k.from === field && k.table === table && k.on_delete === "SET NULL")
    ) &&
    ["Task_status_idx", "Task_columnId_position_idx", "Task_assigneeId_idx"].every((name) =>
      indexes.some((index) => index.name === name)
    );
  if (!complete) throw new Error("Partial Task status migration. Inspect schema before retrying.");
  return true;
}

export async function migrate(
  client: Client,
  directory = join(process.cwd(), "prisma/migrations")
) {
  const folders = (await readdir(directory, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  const migrations = await Promise.all(
    folders.map(async (name) => {
      const sql = (await readFile(join(directory, name, "migration.sql"), "utf8")).replaceAll(
        "\r\n",
        "\n"
      );
      return { name, sql, checksum: createHash("sha256").update(sql).digest("hex") };
    })
  );

  await client.executeMultiple(`
    CREATE TABLE IF NOT EXISTS _prisma_migrations (
      id TEXT PRIMARY KEY NOT NULL, checksum TEXT NOT NULL, finished_at DATETIME,
      migration_name TEXT NOT NULL, logs TEXT, rolled_back_at DATETIME,
      started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      applied_steps_count INTEGER NOT NULL DEFAULT 0
    );
    CREATE UNIQUE INDEX IF NOT EXISTS active_migration_name
      ON _prisma_migrations(migration_name) WHERE rolled_back_at IS NULL;
  `);
  const existing = (
    await client.execute(
      "SELECT * FROM _prisma_migrations WHERE rolled_back_at IS NULL ORDER BY migration_name"
    )
  ).rows;
  const batch: InStatement[] = [];
  for (const [index, row] of existing.entries()) {
    const migration = migrations[index];
    if (!row.finished_at || row.migration_name !== migration?.name) {
      throw new Error("Unknown, out-of-order or incomplete migration: " + row.migration_name);
    }
    const { checksum, name } = migration;
    if (row.checksum === checksum) continue;
    if (row.checksum !== name || legacyChecksums[name] !== checksum) {
      throw new Error("Migration checksum mismatch: " + name);
    }
    batch.push({
      sql: "UPDATE _prisma_migrations SET checksum = ? WHERE id = ?",
      args: [checksum, row.id],
    });
  }

  const pending = migrations.slice(existing.length);
  for (const { name, sql, checksum } of pending) {
    // Claim the name before touching application data. A concurrent runner
    // cannot replay a migration, even if it read the same initial snapshot.
    batch.push({
      sql: `INSERT INTO _prisma_migrations
        (id, checksum, migration_name, finished_at, applied_steps_count)
        VALUES (?, ?, ?, CURRENT_TIMESTAMP, 1)`,
      args: [randomUUID(), checksum, name],
    });
    if (name === statusMigration && (await statusAlreadyApplied(client))) {
      if (checksum !== legacyChecksums[name]) {
        throw new Error("Cannot adopt modified historical migration: " + name);
      }
      continue;
    }
    // libSQL migrate accepts individual statements and disables foreign keys
    // before BEGIN so rebuilding a parent table cannot cascade to its children.
    // Our migration files put each terminating semicolon at the end of a line.
    batch.push(
      ...sql
        .split(/;[ \t]*$/m)
        .map((s) => s.trim())
        .filter(Boolean)
    );
  }
  if (batch.length > 0) {
    // Abort the entire batch if a rebuild left dangling references.
    batch.push(
      "CREATE TABLE _kanban_fk_guard (valid INTEGER CHECK (valid = 1))",
      "INSERT INTO _kanban_fk_guard SELECT NOT EXISTS (SELECT 1 FROM pragma_foreign_key_check)",
      "DROP TABLE _kanban_fk_guard"
    );
    await client.migrate(batch);
  }
  return pending.map(({ name }) => name);
}
