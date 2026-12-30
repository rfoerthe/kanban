import { randomInt } from "node:crypto";
import { existsSync } from "node:fs";
import { appendFile, readFile } from "node:fs/promises";
import type { Config } from "@libsql/client";
import { parse } from "dotenv";
import { passwordSchema } from "../../src/features/auth/schemas";
import { isRemote } from "../migration-config";
import type { Content } from "./content";

// Without characters that look alike or need quoting. 24 of them carry about 139 bits.
const alphabet = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const generate = () =>
  Array.from({ length: 24 }, () => alphabet[randomInt(alphabet.length)]).join("");

export const variable = (username: string) =>
  "DEMO_PASSWORD_" + username.toUpperCase().replaceAll(".", "_");

export async function readEnv(path: string): Promise<Record<string, string>> {
  return existsSync(path) ? parse(await readFile(path, "utf8")) : {};
}

export function passwords(content: Content, env: Record<string, string>) {
  const found = new Map<string, string>();
  for (const { username } of content.teams.flatMap((team) => team.people)) {
    const value = env[variable(username)];
    if (!value) continue;
    const result = passwordSchema.safeParse(value);
    if (!result.success)
      throw new Error(`${variable(username)}: ${result.error.issues[0].message}`);
    found.set(username, value);
  }
  return found;
}

// Completes the file and never changes existing lines. Returns the number of new passwords.
export async function addPasswords(path: string, content: Content, intro: string) {
  const known = passwords(content, await readEnv(path));
  const lines: string[] = [];
  let added = 0;
  for (const team of content.teams) {
    const missing = team.people.filter(({ username }) => !known.has(username));
    if (missing.length) lines.push("", "# Team " + team.title);
    for (const { username, job } of missing)
      lines.push(`# ${username} (${job})`, `${variable(username)}=${generate()}`);
    added += missing.length;
  }
  // Only the owner may read a new file.
  if (added)
    await appendFile(path, (existsSync(path) ? "" : intro) + lines.join("\n") + "\n", {
      mode: 0o600,
    });
  return added;
}

// Each command accepts one kind of database, so a mixed-up file cannot hit the wrong one.
// Returns null while the address or token of the production database is missing.
export function databaseConfig(
  env: Record<string, string | undefined>,
  production: boolean
): Config | null {
  const { TURSO_DATABASE_URL: url = "", TURSO_AUTH_TOKEN: authToken = "", NODE_ENV } = env;
  if (!production) {
    if (!url.startsWith("file:") || NODE_ENV === "production")
      throw new Error("Set TURSO_DATABASE_URL to a local file: database in .env.");
    return { url };
  }
  if (!url.trim() || !authToken.trim()) return null;
  if (!isRemote(url))
    throw new Error("Use a remote TURSO_DATABASE_URL without credentials or query parameters.");
  return { url, authToken };
}
