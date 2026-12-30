import { afterEach, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { prisma } from "@/lib/db/client";
import { signIn, user } from "./fixtures";
import { createBoard, updateBoardAccess } from "@/features/boards/actions";
import { getBoard, getBoardSummaries } from "@/features/boards/queries";
import { createTask, updateTask, assignTaskToBoard } from "@/features/tasks/actions";
import { addComment } from "@/features/tasks/collaboration-actions";
import { updateTool, watchTask } from "@/features/tasks/tool-actions";
import { getTaskDetail } from "@/features/tasks/queries";
import { saveTeam } from "@/features/admin/teams";
import { invite, acceptInvite, revokeInvite } from "@/features/admin/invitations";
import { createToken, revokeToken, toggleIntegration } from "@/features/integrations/actions";
import { api } from "@/features/integrations/api";
import { deliver } from "@/features/integrations/destinations";
import { clearSession } from "@/features/auth/session";
import { GET as maintenance } from "@/app/api/maintenance/route";
import { getSession } from "@/features/auth/session";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function setup() {
  const admin = await user("ops", "ADMIN");
  const member = await user("member");
  const viewer = await user("readonly", "VIEWER");
  await signIn(admin);
  const board = await createBoard("Confidential", "RESTRICTED");
  const todo = board.columns[0];
  return { admin, member, viewer, board, todo };
}

it("enforces individual overrides, global viewer ceilings and revocation when teams change", async () => {
  const { board, admin, todo, member, viewer } = await setup();
  const team = await saveTeam(null, {
    title: "Project",
    users: [member.id, viewer.id],
    grants: [{ boardId: board.id, role: "EDITOR" }],
  });
  await signIn(viewer);
  expect((await getBoardSummaries())[0].canEdit).toBe(false);
  await expect(createTask(todo.id, "Denied")).rejects.toThrow();
  await signIn(member);
  const task = await createTask(todo.id, "Work", "", "HIGH", member.id);
  await updateTool(task.id, 1, { type: "assign", userId: viewer.id, remove: false });
  await signIn(admin);
  await updateBoardAccess(board.id, {
    version: 2,
    visibility: "RESTRICTED",
    members: [{ userId: member.id, role: "VIEWER" }],
  });
  await signIn(member);
  await expect(updateTask(task.id, { title: "Denied" }, 2)).rejects.toThrow();
  await signIn(admin);
  await updateBoardAccess(board.id, { version: 3, visibility: "RESTRICTED", members: [] });
  await saveTeam(team, null);
  const detail = await getTaskDetail(task.id);
  expect(detail?.assignee).toBeNull();
  expect(detail?.people).toEqual([]);
  await signIn(member);
  expect(await getBoard(board.id)).toBeNull();
});

it("consumes single-use invitations without exposing tokens, handles revocation and expiry", async () => {
  const { board, member, admin } = await setup();
  const input = { boardId: board.id, email: "user@example.org", role: "EDITOR" as const };
  const link = await invite(input, false);
  const token = link!.split("#")[1];
  expect(JSON.stringify(await prisma.invitation.findMany())).not.toContain(token);
  await signIn(member);
  expect(await acceptInvite(token)).toBe(board.id);
  expect((await getBoardSummaries())[0].canEdit).toBe(true);
  await expect(acceptInvite(token)).rejects.toThrow();
  await signIn(admin);
  const revoked = await invite(input, false);
  await revokeInvite((await prisma.invitation.findFirstOrThrow()).id);
  await expect(acceptInvite(revoked!.slice(8))).rejects.toThrow();
  const expired = await invite(input, false);
  await prisma.invitation.updateMany({ data: { expiresAt: new Date(0) } });
  await expect(acceptInvite(expired!.split("#")[1])).rejects.toThrow();
  const fresh = await invite({ ...input, role: "VIEWER" }, false);
  await clearSession();
  await acceptInvite(fresh!.split("#")[1], {
    username: "joined",
    firstName: "Join",
    lastName: "Test",
    password: "a long test-only credential",
  });
  expect((await getSession())?.role).toBe("VIEWER");
  expect((await getBoardSummaries())[0].canEdit).toBe(false);
});

function request(token: string, method: string, path: string, body?: unknown) {
  const url = "https://kanban.example/api/v1/" + path;
  return api(
    new Request(url, {
      method,
      headers: { authorization: "Bearer " + token },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    path.split("?")[0].split("/")
  );
}

it("authorizes bearer tokens against live permissions and rejects malformed or stale writes", async () => {
  const { admin, member, board, todo } = await setup();
  const read = await createToken("Readonly", false, 30);
  const write = await createToken("Writer", true, 30);
  const data = { title: "Ticket", columnId: todo.id };
  expect((await request("bad", "GET", "tasks")).status).toBe(401);
  expect((await request(read, "POST", "tasks", data)).status).toBe(403);
  expect((await request(write, "POST", "tasks", { ...data, unexpected: 1 })).status).toBe(400);
  const saved = await request(write, "POST", "tasks", data);
  expect(saved.status).toBe(201);
  const { id } = await saved.json();
  const path = "tasks/" + id;
  const patch = { version: 1, patch: { priority: "HIGH" } };
  expect((await request(write, "PATCH", path, patch)).status).toBe(200);
  expect((await request(write, "PATCH", path, patch)).status).toBe(409);
  expect(
    (
      await request(write, "POST", path + "/move", {
        columnId: board.columns[1].id,
        position: 0,
        version: 2,
      })
    ).status
  ).toBe(200);
  expect((await request(write, "POST", path + "/comments", { body: "API comment" })).status).toBe(
    201
  );
  expect(await (await request(read, "GET", path)).text()).not.toContain("passwordHash");
  await signIn(member);
  const other = await createToken("Member", true, 5);
  expect((await request(other, "GET", path)).status).toBe(404);
  expect((await request(other, "POST", "tasks", data)).status).toBe(404);
  await signIn(admin);
  await updateBoardAccess(board.id, {
    visibility: "RESTRICTED",
    members: [{ userId: member.id, role: "VIEWER" }],
    version: 1,
  });
  expect((await request(other, "GET", path)).status).toBe(200);
  expect((await request(other, "POST", "tasks", data)).status).toBe(404);
  await revokeToken((await prisma.apiToken.findFirstOrThrow({ where: { title: "Writer" } })).id);
  expect((await request(write, "GET", "boards")).status).toBe(401);
  expect(JSON.stringify(await prisma.audit.findMany())).not.toContain(write);
});

it("queues signed webhooks, sends chat and issue payloads, and cancels pending deliveries on transfer", async () => {
  const { board, todo } = await setup();
  const target = await createBoard("Other");
  vi.stubEnv("KANBAN_WEBHOOK_URL", "https://hooks.example/receive");
  vi.stubEnv("KANBAN_WEBHOOK_SECRET", "local-test-secret");
  vi.stubEnv("KANBAN_SLACK_URL", "https://hooks.example/slack");
  vi.stubEnv("KANBAN_TEAMS_URL", "https://hooks.example/teams");
  vi.stubEnv("KANBAN_GITHUB_REPO", "org/repo");
  vi.stubEnv("KANBAN_GITHUB_TOKEN", "local-test-token");
  vi.stubEnv("KANBAN_GITLAB_PROJECT", "org/repo");
  vi.stubEnv("KANBAN_GITLAB_TOKEN", "local-test-token");
  const send = vi.fn(
    async (_url: string, _options: RequestInit) => new Response(null, { status: 201 })
  );
  vi.stubGlobal("fetch", send);
  for (const key of ["WEBHOOK", "SLACK", "TEAMS", "GITHUB", "GITLAB"])
    await toggleIntegration(board.id, key, true);
  const task = await createTask(todo.id, "Ready");
  expect(send).not.toHaveBeenCalled();
  expect(await deliver()).toEqual({ sent: 5, failed: 0 });
  const [, options] = send.mock.calls.find(([url]) => url.endsWith("/receive"))!;
  const signature = createHmac("sha256", "local-test-secret")
    .update(String(options.body))
    .digest("hex");
  expect(new Headers(options.headers).get("x-kanban-signature")).toBe("sha256=" + signature);
  expect(JSON.parse(String(options.body)).task.title).toBe("Ready");
  await updateTask(task.id, { title: "Edited" }, 1);
  expect(await prisma.delivery.count({ where: { sentAt: null } })).toBe(3);
  await assignTaskToBoard(task.id, target.id, 2);
  expect((await deliver()).sent).toBe(0);
  expect(send).toHaveBeenCalledTimes(5);
});

it("rejects unconfigured jobs and accepts a configured job only with its bearer token", async () => {
  vi.stubEnv("CRON_SECRET", undefined);
  const url = "https://kanban.example/api/maintenance";
  expect((await maintenance(new Request(url))).status).toBe(503);
  vi.stubEnv("CRON_SECRET", "job-test");
  expect((await maintenance(new Request(url))).status).toBe(401);
  expect(
    (await maintenance(new Request(url, { headers: { authorization: "Bearer job-test" } }))).status
  ).toBe(200);
});

it("deduplicates mentions for a watcher and does not address restricted notices to outsiders", async () => {
  const { board, admin, todo, member, viewer } = await setup();
  await updateBoardAccess(board.id, {
    version: 1,
    visibility: "RESTRICTED",
    members: [{ userId: member.id, role: "EDITOR" }],
  });
  const task = await createTask(todo.id, "Budget");
  await signIn(member);
  await watchTask(task.id, true);
  await signIn(admin);
  await addComment(task.id, "@member @readonly @member");
  const notices = await prisma.notice.findMany({ where: { taskId: task.id } });
  expect(notices).toHaveLength(1);
  expect(notices[0]).toMatchObject({ kind: "MENTION", userId: member.id });
  expect(await prisma.notice.count({ where: { userId: viewer.id } })).toBe(0);
});

it("sends a single invitation through the configured mail adapter and rolls back a failed delivery", async () => {
  const { board } = await setup();
  vi.stubEnv("KANBAN_ORIGIN", "https://board.example");
  vi.stubEnv("RESEND_API_KEY", "test-only");
  vi.stubEnv("KANBAN_MAIL_FROM", "test@example.org");
  const provider = vi.fn(async (_url: string, _options: RequestInit) =>
    Response.json({ id: "message" })
  );
  vi.stubGlobal("fetch", provider);
  const input = { boardId: board.id, email: "person@example.org", role: "VIEWER" as const };
  expect(await invite(input, true)).toBeNull();
  expect(provider).toHaveBeenCalledTimes(1);
  const payload = JSON.parse(String(provider.mock.calls[0][1].body));
  expect(payload.text).toContain("https://board.example/invite#");
  expect(payload.to).toEqual(["person@example.org"]);
  provider.mockResolvedValueOnce(new Response(null, { status: 500 }));
  await expect(invite({ ...input, email: "different@example.org" }, true)).rejects.toThrow();
  expect(await prisma.invitation.count()).toBe(1);
});

it("exposes only the owner's assigned due dates to a revocable calendar subscription", async () => {
  const { board, admin, todo } = await setup();
  const { createCalendarFeed } = await import("@/features/integrations/actions");
  const { GET } = await import("@/app/api/calendar/[feed]/route");
  const secret = await createCalendarFeed();
  const requestFeed = (token: string) =>
    GET(new Request("https://kanban.example/api/calendar/secret.ics"), {
      params: Promise.resolve({ feed: token + ".ics" }),
    });
  const token = await createToken("Ordinary", false, 5);
  await createTask(todo.id, "My review", "", "HIGH", admin.id, "2027-01-03");
  await createTask(todo.id, "Confidential team task", "", "HIGH", null, "2027-01-04");
  expect((await request(secret, "GET", "boards/" + board.id)).status).toBe(401);
  expect((await requestFeed(token)).status).toBe(404);
  const response = await requestFeed(secret);
  expect(response.status).toBe(200);
  const contents = await response.text();
  expect(contents).toContain("My review");
  expect(contents).not.toContain("Confidential team task");
  await revokeToken((await prisma.apiToken.findFirstOrThrow({ where: { calendarOnly: true } })).id);
  expect((await requestFeed(secret)).status).toBe(404);
});
