import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { vi, beforeAll, beforeEach, afterAll } from "vitest";
import { migrate } from "../scripts/migrations";

// Each test file gets an isolated database, regardless of .env or CI settings.
const directory = mkdtempSync(join(tmpdir(), "kanban-tests-"));
const url = "file:" + join(directory, "test.db");
process.env.TURSO_DATABASE_URL = url;
delete process.env.TURSO_AUTH_TOKEN;

export const jar = new Map<string, string>();
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
    set: (name: string, value: string) => jar.set(name, value),
    delete: (name: string) => jar.delete(name),
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), refresh: vi.fn() }));

beforeAll(async () => {
  const client = createClient({ url });
  try {
    await migrate(client);
  } finally {
    client.close();
  }
});

beforeEach(async () => {
  jar.clear();
  const { prisma } = await import("@/lib/db/client");
  await prisma.task.deleteMany();
  await prisma.label.deleteMany();
  await prisma.board.deleteMany();
  await prisma.user.deleteMany();
  await prisma.loginAttempt.deleteMany();
});

afterAll(async () => {
  const { prisma } = await import("@/lib/db/client");
  await prisma.$disconnect();
  rmSync(directory, { recursive: true, force: true });
});
