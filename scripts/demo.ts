import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import { createClient } from "@libsql/client";
import type { Client, Config } from "@libsql/client";
import { hashPassword, verifyPassword } from "../src/features/auth/password";
import { build, userId } from "./demo/build";
import { people, readContent } from "./demo/content";
import type { Content } from "./demo/content";
import { addPasswords, databaseConfig, passwords, readEnv } from "./demo/credentials";
import { conflicts, inspect, load, remove, schemaDifference } from "./demo/store";
import type { State } from "./demo/store";
import { migrate } from "./migrations";

const { values: options } = parseArgs({
  options: {
    production: { type: "boolean", default: false },
    check: { type: "boolean", default: false },
    replace: { type: "boolean", default: false },
    remove: { type: "boolean", default: false },
    yes: { type: "boolean", default: false },
  },
});
const { production } = options;
const command = production ? "npm run db:demo:prod" : "npm run db:demo";
const file = production ? ".env.prod" : ".env.dev";
const intro = production
  ? `# Production database and sign-ins for the CRM demo data. Keep this file private.
# "${command}" reads it and adds missing passwords. Next.js does not load it.
TURSO_DATABASE_URL=
TURSO_AUTH_TOKEN=
`
  : `# Sign-ins for the CRM demo data in the local database.
# "${command}" reads this file and adds missing passwords. Next.js does not load it.
`;

async function target(content: Content): Promise<Config> {
  const files = { ...(production ? {} : await readEnv(".env")), ...(await readEnv(file)) };
  const config = databaseConfig({ ...files, ...process.env }, production);
  if (config) return config;
  await addPasswords(file, content, intro);
  throw new Error(`Enter TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in ${file}, then try again.`);
}

async function confirm(question: string) {
  if (options.yes) return;
  if (!process.stdin.isTTY) throw new Error("Add --yes to continue without a terminal.");
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await terminal.question(question + " [y/N] ");
  terminal.close();
  if (!/^(y|yes|j|ja)$/i.test(answer.trim())) throw new Error("Cancelled. Nothing changed.");
}

async function prepare(db: Client) {
  if (!production) {
    const applied = await migrate(db);
    if (applied.length) console.log("Applied %d migration(s).", applied.length);
    return;
  }
  const { missing, unknown } = await schemaDifference(db);
  if (missing.length)
    throw new Error(`Deploy first. The database lacks these migrations: ${missing.join(", ")}`);
  if (unknown.length)
    throw new Error(`Update this checkout. It does not know the migrations ${unknown.join(", ")}`);
}

// Tells whether the passwords in the file belong to the accounts in this database.
async function reportSignIns(db: Client, content: Content) {
  const known = passwords(content, await readEnv(file));
  const rows = (await db.execute("SELECT id, passwordHash FROM User")).rows;
  const hashes = new Map(rows.map((row) => [row.id, String(row.passwordHash)]));
  const valid = await Promise.all(
    people(content).map(({ username }) =>
      verifyPassword(known.get(username) ?? "", hashes.get(userId(username)) ?? "")
    )
  );
  const failed = valid.filter((ok) => !ok).length;
  console.log(
    failed
      ? `${failed} of ${valid.length} passwords in ${file} do not match. Load the data again or reset them in the user administration.`
      : `All ${valid.length} passwords in ${file} match.`
  );
}

function additions({ addedTasks, addedComments }: State) {
  return addedTasks || addedComments
    ? ` This also deletes ${addedTasks} card(s) and ${addedComments} comment(s) that people added to the demo boards.`
    : "";
}

async function main() {
  const content = await readContent();
  const cards = content.boards.reduce((sum, board) => sum + board.tasks.length, 0);
  const summary = `${people(content).length} users, ${content.teams.length} teams, ${content.boards.length} boards, ${cards + content.backlog.length} tasks`;
  if (options.check) return console.log("The files are valid:", summary);
  if (options.replace && options.remove) throw new Error("Choose either --replace or --remove.");

  const config = await target(content);
  const db = createClient(config);
  try {
    await prepare(db);
    const state = await inspect(db);
    const { users, boards, tasks } = state;
    console.log(`Database: ${config.url} (${users} users, ${boards} boards, ${tasks} tasks)`);

    if (options.remove) {
      if (!state.loaded) return console.log("There is no demo data in this database.");
      if (production || additions(state))
        await confirm("Remove all demo users, teams, boards and tasks?" + additions(state));
      await remove(db);
      return console.log("Removed the demo data. KAN numbers are not reused.");
    }
    if (state.loaded && !options.replace) {
      console.log("The demo data is already there. Nothing changed.");
      await reportSignIns(db, content);
      return console.log(`Start over with "${command} -- --replace" or "${command} -- --remove".`);
    }

    // The bootstrap script only works while there are no users at all.
    if (!state.admins)
      throw new Error(
        `Create an administrator first: npm run ${production ? "db:bootstrap" : "db:seed"}`
      );
    const taken = await conflicts(db, content);
    if (taken.length) throw new Error("These names are already in use: " + taken.join(", "));
    if (production || additions(state))
      await confirm(
        `${state.loaded ? "Replace the demo data with" : "Add"} ${summary}?${additions(state)}`
      );

    const added = await addPasswords(file, content, intro);
    if (added) console.log("Stored %d new password(s) in %s.", added, file);
    const known = passwords(content, await readEnv(file));
    const hashes = await Promise.all(
      Array.from(known, async ([name, password]) => [name, await hashPassword(password)] as const)
    );
    await load(db, build(content, new Map(hashes)), state.loaded > 0);
    console.log("Loaded %s.", summary);
    console.log("Sign in with a username and password from %s.", file);
  } finally {
    db.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
