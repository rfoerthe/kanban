import { pbkdf2Sync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { jar } from "./setup";
import { signIn, user } from "./fixtures";
import { prisma } from "@/lib/db/client";
import { getSession, requireRole } from "@/features/auth/session";
import { hashPassword, verifyPassword } from "@/features/auth/password";
import { changePassword, login, logout } from "@/features/auth/actions";
import { createUser, deleteUser, resetPassword, updateUser } from "@/features/users/actions";
import { createBoard } from "@/features/boards/actions";
import { updateTask } from "@/features/tasks/actions";

const password = "a local test passphrase";
const cookie = "kanban_session";

describe("session lifecycle", () => {
  it("only accepts live opaque sessions and invalidates logout server-side", async () => {
    const account = await user("alice", "ADMIN", await hashPassword(password));
    jar.set(cookie, Buffer.from(JSON.stringify({ userId: account.id })).toString("base64"));
    expect(await getSession()).toBeNull();
    const result = await login("alice", password);
    expect(result.success).toBe(true);
    expect(result.user).not.toHaveProperty("passwordHash");
    const token = jar.get(cookie)!;
    const session = await prisma.session.findFirstOrThrow();
    expect(session.tokenHash).not.toBe(token);
    expect((await getSession())?.id).toBe(account.id);
    await logout();
    expect(jar.has(cookie)).toBe(false);
    jar.set(cookie, token);
    expect(await getSession()).toBeNull();
    await expect(requireRole(["ADMIN"])).rejects.toThrow("Unauthorized");
  });

  it("rejects expired sessions even when the browser still has the cookie", async () => {
    await signIn(await user("alice"));
    await prisma.session.updateMany({ data: { expiresAt: new Date(0) } });
    expect(await getSession()).toBeNull();
  });

  it("rotates the current session on change and revokes all sessions on reset", async () => {
    const alice = await user("alice", "USER", await hashPassword(password));
    const a = await signIn(alice);
    jar.clear();
    const b = await signIn(alice);
    expect((await changePassword(password, "short")).success).toBe(false);
    expect((await changePassword(password, password + "2")).success).toBe(true);
    const rotated = jar.get(cookie)!;
    expect(rotated).not.toBe(b);
    expect((await getSession())?.id).toBe(alice.id);
    for (const token of [a, b]) {
      jar.set(cookie, token);
      expect(await getSession()).toBeNull();
    }
    await signIn(await user("admin", "ADMIN"));
    expect((await resetPassword(alice.id, password + "3")).success).toBe(true);
    jar.set(cookie, rotated);
    expect(await getSession()).toBeNull();
  });

  it("accepts a legacy password once and upgrades its stored format", async () => {
    const salt = Buffer.alloc(16, 2);
    const old = salt.toString("hex") + ":" + pbkdf2Sync("legacy", salt, 100000, 64, "sha512").toString("hex");
    await user("old", "USER", old);
    expect((await login("old", "legacy")).success).toBe(true);
    const after = await prisma.user.findFirstOrThrow();
    expect(after.passwordHash).not.toBe(old);
    expect(await verifyPassword("legacy", after.passwordHash)).toBe(true);
  });

  it("bounds consecutive failures in a database-backed window", async () => {
    await user("alice", "USER", await hashPassword(password));
    for (let n = 0; n < 5; n++) expect((await login("alice", "wrong")).success).toBe(false);
    expect((await login("alice", password)).error).toMatch(/Too many/);
    await prisma.loginAttempt.updateMany({ data: { expiresAt: new Date(0) } });
    expect((await login("alice", password)).success).toBe(true);
    expect(await prisma.loginAttempt.count()).toBe(0);
  });
});

describe("authorization and input validation", () => {
  it("keeps the last administrator and rejects unknown roles and weak passwords", async () => {
    const admin = await user("admin", "ADMIN");
    await signIn(admin);
    expect((await updateUser(admin.id, { role: "USER" })).success).toBe(false);
    expect((await updateUser(admin.id, { role: "OWNER" })).success).toBe(false);
    expect((await deleteUser(admin.id)).success).toBe(false);
    const input = { firstName: "A", lastName: "B", username: "test", role: "USER" };
    expect((await createUser({ ...input, password: "weak" })).success).toBe(false);
    expect((await createUser({ ...input, password })).success).toBe(true);
    expect((await createUser({ ...input, password })).success).toBe(false);
    expect(await prisma.user.count({ where: { role: "ADMIN" } })).toBe(1);
  });

  it("rejects unexpected mutation fields and empty titles before persisting", async () => {
    await signIn(await user("admin", "ADMIN"));
    const extraFields = { title: "edit", columnId: "not-an-editable-field" };
    await expect(updateTask("id", extraFields, 1)).rejects.toThrow(/columnId/);
    await expect(createBoard(" ")).rejects.toThrow();
    expect(await prisma.board.count()).toBe(0);
    await signIn(await user("reader", "VIEWER"));
    await expect(updateTask("id", { title: "edit" }, 1)).rejects.toThrow("Forbidden");
  });
});
