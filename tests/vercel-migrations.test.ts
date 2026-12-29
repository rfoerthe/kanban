import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { migrationConfig } from "../scripts/migration-config";

const production = {
  VERCEL: "1",
  VERCEL_ENV: "production",
  VERCEL_TARGET_ENV: "production",
  TURSO_DATABASE_URL: "libsql://kanban.example.invalid",
  TURSO_AUTH_TOKEN: "test-only",
};

describe("Vercel database migrations", () => {
  it("uses the configured remote database in Production", () => {
    expect(migrationConfig(production, true)).toEqual({
      url: production.TURSO_DATABASE_URL,
      authToken: production.TURSO_AUTH_TOKEN,
    });
  });

  it.each([
    ["preview", "preview"],
    ["preview", "staging"],
    ["development", "development"],
  ])("skips %s builds targeting %s even with credentials", (VERCEL_ENV, VERCEL_TARGET_ENV) => {
    expect(migrationConfig({ ...production, VERCEL_ENV, VERCEL_TARGET_ENV }, true)).toBeNull();
  });

  it.each([
    { VERCEL: undefined },
    { VERCEL_ENV: undefined },
    { VERCEL_ENV: "unknown" },
    { VERCEL_ENV: "preview", VERCEL_TARGET_ENV: "production" },
    { VERCEL_TARGET_ENV: "staging" },
  ])("rejects a missing or ambiguous production environment %o", (override) => {
    expect(() => migrationConfig({ ...production, ...override }, true)).toThrow(/deployment target/);
  });

  it.each([
    { TURSO_DATABASE_URL: undefined },
    { TURSO_DATABASE_URL: "file:./dev.db" },
    { TURSO_DATABASE_URL: "libsql://kanban.example.invalid?tls=0" },
    { TURSO_DATABASE_URL: "http://kanban.example.invalid" },
    { TURSO_AUTH_TOKEN: undefined },
    { TURSO_AUTH_TOKEN: " " },
  ])("rejects invalid Production settings %o", (override) => {
    expect(() => migrationConfig({ ...production, ...override }, true)).toThrow(/TURSO_/);
  });

  it("still permits local SQLite for manual migrations", () => {
    const url = "file:./dev.db";
    expect(migrationConfig({ TURSO_DATABASE_URL: url }, false)).toMatchObject({ url });
  });

  it("exits with a failure without leaking credentials on a misconfigured deployment", () => {
    const result = spawnSync(
      process.execPath,
      ["--import", "tsx", "scripts/migrate-turso.ts", "--vercel"],
      {
        encoding: "utf8",
        env: { ...process.env, ...production, TURSO_DATABASE_URL: "file::memory:" },
      }
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("TURSO_DATABASE_URL");
    expect(result.stderr).not.toContain(production.TURSO_AUTH_TOKEN);
  });
});
