import { randomUUID } from "node:crypto";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import type { Client, InStatement, InValue } from "@libsql/client";
import { prefix, tables } from "./build";
import type { Rows } from "./build";
import { people, reference } from "./content";
import type { Content } from "./content";

const demo = `'${prefix}%'`;

async function numbers<K extends string>(db: Client, queries: Record<K, string>) {
  const names = Object.keys(queries) as K[];
  const { rows } = await db.execute(
    "SELECT " + names.map((name) => `(${queries[name]}) AS "${name}"`).join(", ")
  );
  return Object.fromEntries(names.map((name) => [name, Number(rows[0][name])])) as Record<
    K,
    number
  >;
}

export function inspect(db: Client) {
  const onDemoBoard = `columnId IN (SELECT id FROM "Column" WHERE boardId LIKE ${demo})`;
  return numbers(db, {
    users: "SELECT count(*) FROM User",
    boards: "SELECT count(*) FROM Board",
    tasks: "SELECT count(*) FROM Task",
    admins: "SELECT count(*) FROM User WHERE role = 'ADMIN'",
    loaded:
      "SELECT " +
      ["User", "Team", "Board", "Task"]
        .map((table) => `(SELECT count(*) FROM ${table} WHERE id LIKE ${demo})`)
        .join(" + "),
    // Later additions by people. Copies of recurring cards have no creator.
    addedTasks: `SELECT count(*) FROM Task
      WHERE ${onDemoBoard} AND id NOT LIKE ${demo} AND createdById IS NOT NULL`,
    addedComments: `SELECT count(*) FROM TaskComment WHERE id NOT LIKE ${demo}
      AND taskId IN (SELECT id FROM Task WHERE id LIKE ${demo} OR ${onDemoBoard})`,
  });
}
export type State = Awaited<ReturnType<typeof inspect>>;

// Names that existing people or teams already use.
export async function conflicts(db: Client, content: Content) {
  const taken = async (table: string, column: string, values: string[]) =>
    (
      await db.execute({
        sql: `SELECT ${column} AS name FROM ${table}
          WHERE id NOT LIKE ${demo} AND ${column} IN (${values.map(() => "?").join(", ")})`,
        args: values,
      })
    ).rows.map((row) => String(row.name));
  return [
    ...(await taken(
      "User",
      "username",
      people(content).map((p) => p.username)
    )),
    ...(await taken(
      "Team",
      "title",
      content.teams.map((team) => team.title)
    )),
  ];
}

// Read-only counterpart of the migrator for databases that only a release may change.
export async function schemaDifference(
  db: Client,
  directory = join(process.cwd(), "prisma/migrations")
) {
  const known = (await readdir(directory, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  const ledger = "SELECT 1 FROM sqlite_master WHERE name = '_prisma_migrations'";
  const applied = (await db.execute(ledger)).rows.length
    ? (
        await db.execute(
          "SELECT migration_name FROM _prisma_migrations WHERE rolled_back_at IS NULL AND finished_at IS NOT NULL"
        )
      ).rows.map((row) => String(row.migration_name))
    : [];
  return {
    missing: known.filter((name) => !applied.includes(name)),
    unknown: applied.filter((name) => !known.includes(name)),
  };
}

function inserts(rows: Rows): InStatement[] {
  return tables.flatMap((table) => {
    const statements: InStatement[] = [];
    for (let start = 0; start < rows[table].length; start += 100) {
      const part = rows[table].slice(start, start + 100);
      const columns = Object.keys(part[0]);
      const values = `(${columns.map(() => "?").join(",")})`;
      statements.push({
        sql: `INSERT INTO "${table}" (${columns.map((c) => `"${c}"`).join(",")})
          VALUES ${part.map(() => values).join(",")}`,
        args: part.flatMap((row): InValue[] => columns.map((column) => row[column])),
      });
    }
    return statements;
  });
}

// The database assigns the KAN numbers. Texts refer to other cards by board and id.
function references(rows: Rows): InStatement[] {
  return (["Task", "TaskComment"] as const).flatMap((table) => {
    const column = table === "Task" ? "description" : "body";
    return rows[table].flatMap((row) =>
      Array.from(String(row[column]).matchAll(reference), ([text, board, card]) => ({
        sql: `UPDATE "${table}" SET "${column}" = replace("${column}", ?,
          'KAN-' || (SELECT number FROM Ticket WHERE taskId = ?)) WHERE id = ?`,
        args: [text, `${prefix}${board}-card-${card}`, row.id],
      }))
    );
  });
}

// A column cannot be deleted while it holds cards, so cards go first.
const removals = [
  `DELETE FROM Task WHERE id LIKE ${demo}
    OR columnId IN (SELECT id FROM "Column" WHERE boardId LIKE ${demo})`,
  `DELETE FROM Label WHERE scope LIKE 'board:${prefix}%'`,
  `DELETE FROM Board WHERE id LIKE ${demo}`,
  `DELETE FROM Team WHERE id LIKE ${demo}`,
  `DELETE FROM User WHERE id LIKE ${demo}`,
];
const audit = (action: string, target: string): InStatement => ({
  sql: "INSERT INTO Audit (id, actor, action, target) VALUES (?, 'db:demo', ?, ?)",
  args: [randomUUID(), action, target],
});

// One atomic batch. If any statement fails, the database stays as it was.
export async function load(db: Client, rows: Rows, replace = false) {
  const summary = `${rows.User.length} users, ${rows.Board.length} boards, ${rows.Task.length} tasks`;
  await db.batch(
    [
      ...(replace ? removals : []),
      ...inserts(rows),
      ...references(rows),
      // Existing ideas keep their place at the top of the shared backlog.
      {
        sql: `UPDATE Task SET backlogRank = backlogRank + (SELECT coalesce(max(backlogRank), 0)
            FROM Task WHERE columnId IS NULL AND archivedAt IS NULL AND id NOT LIKE ${demo})
          WHERE columnId IS NULL AND id LIKE ${demo}`,
        args: [],
      },
      audit(replace ? "DEMO_DATA_REPLACED" : "DEMO_DATA_LOADED", summary),
    ],
    "write"
  );
}

export async function remove(db: Client) {
  await db.batch(
    [
      ...removals,
      `DELETE FROM Pulse WHERE scope LIKE 'b:${prefix}%' OR scope LIKE 'u:${prefix}%'`,
      audit("DEMO_DATA_REMOVED", prefix + "*"),
    ],
    "write"
  );
}
