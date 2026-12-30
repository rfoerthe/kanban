import "server-only";
import { z } from "zod";
import { createHmac } from "node:crypto";
import { prisma } from "@/lib/db/client";

export const destination = z.enum(["WEBHOOK", "SLACK", "TEAMS", "GITHUB", "GITLAB"]);
type Target = z.infer<typeof destination>;
type Config = { url: string; headers?: Record<string, string>; secret?: string };
function https(value: string | undefined) {
  if (!value) return;
  const url = URL.parse(value);
  if (url?.protocol === "https:" && !url.username && !url.password) return url.href;
}

// Only the operator can configure outbound URLs. Board input never supplies a host or credentials.
function config(key: Target): Config | undefined {
  const env = process.env;
  if (
    key === "GITHUB" &&
    env.KANBAN_GITHUB_TOKEN &&
    /^[\w.-]+\/[\w.-]+$/.test(env.KANBAN_GITHUB_REPO ?? "")
  ) {
    return {
      url: "https://api.github.com/repos/" + env.KANBAN_GITHUB_REPO + "/issues",
      headers: {
        Authorization: "Bearer " + env.KANBAN_GITHUB_TOKEN,
        Accept: "application/vnd.github+json",
      },
    };
  }
  if (key === "GITLAB" && env.KANBAN_GITLAB_PROJECT && env.KANBAN_GITLAB_TOKEN) {
    return {
      url:
        "https://gitlab.com/api/v4/projects/" +
        encodeURIComponent(env.KANBAN_GITLAB_PROJECT) +
        "/issues",
      headers: { "PRIVATE-TOKEN": env.KANBAN_GITLAB_TOKEN },
    };
  }
  if (key === "SLACK" || key === "TEAMS" || key === "WEBHOOK") {
    const url = https(env["KANBAN_" + key + "_URL"]);
    if (!url) return;
    if (key === "WEBHOOK") {
      const secret = env.KANBAN_WEBHOOK_SECRET;
      if (!secret) return;
      return { url, secret };
    }
    return { url };
  }
}

export function connections() {
  return destination.options.map((key) => ({ key, configured: !!config(key) }));
}

function bodyFor(
  key: Target,
  item: {
    id: string;
    kind: string;
    task: {
      id: string;
      title: string;
      status: string;
      ticket: { number: number } | null;
      column: { boardId: string } | null;
    };
  }
) {
  const { task, kind, id } = item;
  const title = "KAN-" + task.ticket?.number + " · " + task.title;
  const link = https(process.env.KANBAN_ORIGIN);
  const url = link ? new URL("/tasks/" + task.id, link).href : "";
  const text = kind + " · " + title;
  switch (key) {
    case "SLACK":
      return {
        text:
          text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;") + " " + url,
        unfurl_links: false,
        unfurl_media: false,
      };
    case "TEAMS":
      return {
        type: "message",
        attachments: [
          {
            contentType: "application/vnd.microsoft.card.adaptive",
            contentUrl: null,
            content: {
              type: "AdaptiveCard",
              version: "1.2",
              body: [{ type: "TextBlock", text, wrap: true }],
              actions: url ? [{ type: "Action.OpenUrl", title: "Kanban", url }] : [],
            },
          },
        ],
      };
    case "GITHUB":
      return { title, body: url };
    case "GITLAB":
      return { title, description: url };
    default:
      return {
        id,
        event: kind,
        boardId: task.column?.boardId,
        task: {
          id: task.id,
          title: task.title,
          status: task.status,
          number: task.ticket?.number,
          url,
        },
      };
  }
}

export async function deliver(limit = 20) {
  const now = new Date();
  const pending = await prisma.delivery.findMany({
    where: { sentAt: null, nextAttempt: { lte: now }, attempts: { lt: 6 } },
    orderBy: { createdAt: "asc" },
    take: limit,
    select: { id: true },
  });
  let sent = 0,
    failed = 0;
  for (const { id } of pending) {
    const lease = await prisma.delivery.updateMany({
      where: { id, sentAt: null, nextAttempt: { lte: now }, attempts: { lt: 6 } },
      data: { nextAttempt: new Date(Date.now() + 120000), attempts: { increment: 1 } },
    });
    if (!lease.count) continue;
    const item = await prisma.delivery.findUnique({
      where: { id },
      include: {
        integration: true,
        task: {
          select: {
            id: true,
            title: true,
            status: true,
            ticket: { select: { number: true } },
            column: { select: { boardId: true } },
          },
        },
      },
    });
    if (!item) continue;
    if (item.task.column?.boardId !== item.integration.boardId) {
      await prisma.delivery.deleteMany({ where: { id } });
      continue;
    }
    const key = destination.parse(item.integration.destination);
    const target = config(key);
    try {
      if (!target) throw new Error("Missing destination");
      const body = JSON.stringify(bodyFor(key, item));
      const headers = new Headers({ "Content-Type": "application/json", ...target.headers });
      if (target.secret) {
        headers.set("X-Kanban-Delivery", id);
        headers.set(
          "X-Kanban-Signature",
          "sha256=" + createHmac("sha256", target.secret).update(body).digest("hex")
        );
      }
      const res = await fetch(target.url, {
        method: "POST",
        body,
        headers,
        redirect: "error",
        signal: AbortSignal.timeout(6000),
      });
      await res.body?.cancel();
      if (!res.ok) throw new Error("Delivery failed");
      await prisma.delivery.updateMany({ where: { id }, data: { sentAt: new Date() } });
      sent++;
    } catch {
      await prisma.delivery.updateMany({
        where: { id },
        data: { nextAttempt: new Date(Date.now() + 60000 * 2 ** item.attempts) },
      });
      failed++;
    }
  }
  return { sent, failed };
}
