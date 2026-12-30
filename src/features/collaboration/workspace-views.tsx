"use client";
import { useTranslator } from "@/features/i18n/locale";

import Link from "next/link";
import Form from "next/form";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  Check,
  ArrowUpRight,
  CalendarCheck,
  ShieldAlert,
  Inbox,
  Search,
  Activity,
  Layers,
} from "lucide-react";
import { PageHeader, useWorkspace } from "@/components/workspace";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ActionForm } from "@/components/action-form";
import { eventLabels } from "@/features/tasks/describe-event";
import { dateLabel } from "@/features/tasks/components/task-badges";
import type { Summary, overview, inbox, searchWorkspace } from "./queries";
import { markRead } from "./actions";

export function SearchShortcut() {
  const router = useRouter();
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        router.push("/search");
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [router]);
  return null;
}

function Item({ task }: { task: Summary }) {
  const tr = useTranslator();

  const { now } = useWorkspace();
  const late =
    task.dueDate &&
    task.status === "OPEN" &&
    task.dueDate.toISOString().slice(0, 10) < new Date(now).toISOString().slice(0, 10);
  return (
    <Link
      href={"/tasks/" + task.id}
      prefetch={false}
      className="block rounded-lg px-1 py-3 hover:bg-muted"
    >
      <span className="flex items-start gap-3">
        <span className="min-w-0 flex-1 break-words text-sm font-medium">{task.title}</span>
        {task.dueDate && (
          <span className={late ? "text-xs font-medium text-destructive" : "hint"}>
            {dateLabel(task.dueDate, tr.language)}
          </span>
        )}
      </span>
      <span className="hint block break-words">
        KAN-{task.ticket?.number} ·{" "}
        {task.column ? task.column.board.title + " / " + task.column.title : tr("Backlog")}
      </span>
      {task.blockReason && (
        <span className="block break-words text-xs text-destructive">{task.blockReason}</span>
      )}
    </Link>
  );
}

export function Dashboard({ data }: { data: Awaited<ReturnType<typeof overview>> }) {
  const tr = useTranslator();

  const { user } = useWorkspace();
  const stats = [
    { label: tr("My open tasks"), count: data.total, status: "OPEN", Icon: Layers },
    { label: tr("Due today"), count: data.due, status: "TODAY", Icon: CalendarCheck },
    { label: tr("Overdue"), count: data.late, status: "LATE", Icon: Bell },
    { label: tr("Blocked"), count: data.blocked, status: "BLOCKED", Icon: ShieldAlert },
  ];
  return (
    <>
      <PageHeader title={tr("Dashboard")} />
      <div className="workspace-body">
        <div className="mx-auto max-w-7xl space-y-5">
          <div>
            <p className="hint">@{user.username}</p>
            <h2 className="text-xl font-semibold tracking-tight">{tr("My work")}</h2>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {stats.map(({ label, count, status, Icon }) => (
              <Link
                className="panel group space-y-3 hover:border-primary"
                key={status}
                href={"/tasks?assignee=me&status=" + status}
              >
                <div className="flex items-center justify-between gap-1">
                  <Icon className="size-4 text-primary" />
                  <ArrowUpRight className="size-4 text-muted-foreground group-hover:text-primary" />
                </div>
                <div className="text-3xl font-semibold tabular-nums">{count}</div>
                <p className="hint">{label}</p>
              </Link>
            ))}
          </div>
          <div className="grid items-start gap-4 xl:grid-cols-[1.3fr_1fr]">
            <section className="panel">
              <div className="flex justify-between">
                <h2 className="panel-title">{tr("Up next")}</h2>
                <Link
                  href="/tasks?assignee=me&status=OPEN&sort=due"
                  className="hint hover:underline"
                >
                  {tr("View all ↗")}
                </Link>
              </div>
              <div className="mt-2 divide-y">
                {data.mine.map((t) => (
                  <Item key={t.id} task={t} />
                ))}
                {!data.mine.length && (
                  <p className="hint py-6">{tr("No open tasks assigned to you.")}</p>
                )}
              </div>
            </section>
            <section className="panel">
              <h2 className="panel-title tool-row">
                <Activity className="size-4 text-primary" />
                {tr("Recent activity")}
              </h2>
              <ol className="mt-3 max-h-[34rem] divide-y overflow-auto">
                {data.activity.map((e) => (
                  <li key={e.id} className="space-y-1 py-2.5 text-sm">
                    <p className="hint break-words">
                      {e.actorName} · {dateLabel(e.createdAt, tr.language)} ·{" "}
                      {e.createdAt.toISOString().slice(11, 16)} UTC
                    </p>
                    <p>{tr(eventLabels[e.eventType])}</p>
                    <Link
                      className="block truncate font-medium hover:underline"
                      prefetch={false}
                      href={"/tasks/" + e.task.id + "#history"}
                    >
                      {e.task.title}
                    </Link>
                  </li>
                ))}
                {!data.activity.length && <li className="hint">{tr("No activity yet.")}</li>}
              </ol>
            </section>
          </div>
        </div>
      </div>
    </>
  );
}

export function InboxView({ data }: { data: Awaited<ReturnType<typeof inbox>> }) {
  const tr = useTranslator();

  const { unread } = useWorkspace();
  return (
    <>
      <PageHeader title={tr("Inbox")}>
        {unread > 0 && (
          <ActionForm save={() => markRead()}>
            <Button size="sm" type="submit">
              <Check />
              {tr("Mark all read")}
            </Button>
          </ActionForm>
        )}
      </PageHeader>
      <div className="workspace-body">
        <div className="mx-auto grid max-w-6xl items-start gap-4 lg:grid-cols-[1.3fr_1fr]">
          <section className="panel">
            <h2 className="panel-title tool-row">
              <Inbox className="size-4" />
              {tr("Notifications ·")} {unread}
            </h2>
            <div className="mt-3 divide-y">
              {data.messages.map((m) => (
                <div key={m.id} className={"py-3 " + (m.readAt ? "text-muted-foreground" : "")}>
                  <div className="tool-row text-sm">
                    {!m.readAt && <span className="size-2 rounded-full bg-primary" />}
                    <span className="min-w-0 flex-1 break-words">
                      {m.actor} ·{" "}
                      {m.kind === "MENTION"
                        ? tr("Mentioned you")
                        : m.kind === "DUE_SOON"
                          ? tr("Due soon")
                          : m.kind === "OVERDUE"
                            ? tr("Overdue")
                            : m.kind === "DUE_TODAY"
                              ? tr("Due today")
                              : tr(eventLabels[m.kind as keyof typeof eventLabels] ?? m.kind)}
                    </span>
                    <span className="hint">{dateLabel(m.createdAt, tr.language)}</span>
                    {!m.readAt && (
                      <ActionForm save={() => markRead(m.id)}>
                        <Button
                          type="submit"
                          variant="outline"
                          aria-label={tr("Mark as read")}
                          size="icon-sm"
                        >
                          <Check />
                        </Button>
                      </ActionForm>
                    )}
                  </div>
                  <Item task={m.task} />
                </div>
              ))}
              {!data.messages.length && <p className="hint">{tr("You are all caught up.")}</p>}
            </div>
          </section>
          <section className="panel">
            <h2 className="panel-title tool-row">
              <Bell className="size-4" />
              {tr("Due soon and overdue")}
            </h2>
            <p className="hint mt-2">{tr("Assigned and watched tasks due within two days.")}</p>
            {data.reminders.map((t) => (
              <Item key={t.id} task={t} />
            ))}
            {!data.reminders.length && <p className="hint mt-3">{tr("No reminders.")}</p>}
          </section>
        </div>
      </div>
    </>
  );
}

export function SearchView({
  q,
  results,
}: {
  q: string;
  results: Awaited<ReturnType<typeof searchWorkspace>> | null;
}) {
  const tr = useTranslator();

  return (
    <>
      <PageHeader title={tr("Search")} />
      <div className="workspace-body">
        <div className="mx-auto max-w-4xl space-y-4">
          <Form action="/search" key={q} className="flex gap-2">
            <Input
              name="q"
              maxLength={200}
              required
              defaultValue={q}
              autoFocus
              placeholder={tr("Search boards, tasks, labels and comments")}
              aria-label={tr("Search workspace")}
            />
            <Button type="submit">
              <Search />
              {tr("Search")}
            </Button>
          </Form>
          {results ? (
            <div className="grid items-start gap-4 md:grid-cols-2">
              <section className="panel">
                <h2 className="panel-title">
                  {tr("Tasks ·")} {results.tasks.length}
                </h2>
                {results.tasks.map((t) => (
                  <Item task={t} key={t.id} />
                ))}
              </section>
              <div className="space-y-4">
                <section className="panel space-y-2">
                  <h2 className="panel-title">
                    {tr("Boards ·")} {results.boards.length}
                  </h2>
                  {results.boards.map((b) => (
                    <Link
                      className="block truncate text-sm hover:underline"
                      href={"/boards/" + b.id}
                      key={b.id}
                    >
                      {b.title}
                    </Link>
                  ))}
                </section>
                <section className="panel space-y-2">
                  <h2 className="panel-title">
                    {tr("Labels ·")} {results.labels.length}
                  </h2>
                  {results.labels.map((l) => (
                    <Link
                      className="mr-2 inline-block rounded bg-muted px-2 py-1 text-sm hover:underline"
                      key={l.id}
                      href={"/tasks?label=" + l.id}
                    >
                      {l.name}
                    </Link>
                  ))}
                </section>
                <section className="panel space-y-2">
                  <h2 className="panel-title">
                    {tr("Comments ·")} {results.comments.length}
                  </h2>
                  {results.comments.map((c) => (
                    <Link
                      className="block border-t py-2 text-sm"
                      href={"/tasks/" + c.task.id}
                      key={c.id}
                    >
                      <b>{c.authorName}</b> · {c.task.title}
                      <p className="hint line-clamp-3 break-words">{c.body}</p>
                    </Link>
                  ))}
                </section>
              </div>
            </div>
          ) : (
            <p className="hint">
              {tr(
                "Use Ctrl / ⌘ K to open search. On a board, press / to filter or N to create a task."
              )}
            </p>
          )}
        </div>
      </div>
    </>
  );
}
