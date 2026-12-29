import { createClient } from "@libsql/client";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { migrate } from "../../scripts/migrations";
import { hashPassword } from "../../src/features/auth/password";
import { testPassword } from "./test-data";

async function start() {
  const directory = mkdtempSync(join(tmpdir(), "kanban-e2e-"));
  const url = "file:" + join(directory, "fixture.db");
  process.on("exit", () => rmSync(directory, { recursive: true, force: true }));
  const db = createClient({ url });
  try {
    await migrate(db);
    const hash = await hashPassword(testPassword);
    for (const [username, role] of [
      ["admin", "ADMIN"],
      ["editor", "USER"],
      ["reader", "VIEWER"],
    ]) {
      await db.execute({
        sql: "INSERT INTO User (id,username,firstName,lastName,role,passwordHash) VALUES (?,?,?,'Tester',?,?)",
        args: [username, username, username, role, hash],
      });
    }
    await db.executeMultiple(`
      INSERT INTO Board (id,title,updatedAt) VALUES ('project','Project Board',CURRENT_TIMESTAMP);
      INSERT INTO "Column" (id,title,boardId,position,category) VALUES
        ('todo','To Do','project',0,'TODO'), ('done','Done','project',1,'DONE');
      INSERT INTO Task (id,title,columnId,position,updatedAt) VALUES ('card','First card','todo',0,CURRENT_TIMESTAMP);
    `);
    await db.batch(
      Array.from({ length: 22 }, (_, i) => ({
        sql: "INSERT INTO Task (id,title,updatedAt) VALUES (?,?,CURRENT_TIMESTAMP)",
        args: ["item" + i, "List item " + i],
      }))
    );
  } finally {
    db.close();
  }

  const next = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3317"],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        NODE_ENV: "production",
        TURSO_DATABASE_URL: url,
        TURSO_AUTH_TOKEN: "",
      },
    }
  );
  const stop = () => next.kill("SIGTERM");
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
  next.on("exit", (code) => {
    process.exitCode = code ?? 0;
  });
}

start().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
