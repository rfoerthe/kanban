"use client";
import { useTranslator } from "@/features/i18n/locale";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, CalendarRange, Download, ListTree } from "lucide-react";
import { PageHeader, useWorkspace } from "@/components/workspace";
import { buttonVariants } from "@/components/ui/button";
import { selectClass } from "@/components/feedback";
import { isoDay, day } from "@/features/reports/metrics";
import type { Plan } from "./queries";
import { cn } from "@/lib/utils";

const cell = (date: Date | null) => (date ? isoDay(date) : "");
export function Planner({ plan, timeline }: { plan: Plan; timeline: boolean }) {
  const tr = useTranslator();

  const { boards, now } = useWorkspace();
  const { tasks, month, boardId, first, start, next } = plan;
  const router = useRouter();
  const days = Array.from({ length: 42 }, (_, i) => isoDay(+first + i * day));
  const width = Math.round((+next - +start) / day);
  const monthFormat = new Intl.DateTimeFormat(tr.language === "de" ? "de-DE" : "en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const months = Array.from(
    { length: 37 },
    (_, i) => new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i - 18, 1))
  );
  function path(m = month, t = timeline, b = boardId) {
    const q = new URLSearchParams({ month: m, view: t ? "timeline" : "calendar" });
    if (b) q.set("board", b);
    return "/planning?" + q;
  }
  const previous = isoDay(+start - day).slice(0, 7);
  const range = Array.from({ length: width }, (_, i) => isoDay(+start + i * day));
  const visible = tasks.filter((t) => {
    const a = t.plannedAt ?? t.dueDate ?? t.repeatAt;
    const b = t.dueDate ?? a;
    return a && b && a < next && b >= start;
  });
  return (
    <>
      <PageHeader title={tr("Planning")}>
        <Link
          href="/tasks?view=backlog"
          className={buttonVariants({ size: "sm", variant: "outline" })}
        >
          {tr("Backlog")}
        </Link>
        <a
          href={"/api/export/ics" + (boardId ? "?board=" + boardId : "")}
          className={buttonVariants({ size: "sm", variant: "outline" })}
        >
          <Download />
          iCal
        </a>
      </PageHeader>
      <div className="workspace-body">
        <div className="mx-auto max-w-[105rem] space-y-4">
          <div className="tool-row">
            <Link
              href={path(previous)}
              className={buttonVariants({ variant: "outline", size: "icon" })}
              aria-label={tr("Previous month")}
            >
              <ArrowLeft />
            </Link>
            <select
              className={selectClass + " w-44"}
              value={month}
              onChange={(e) => router.push(path(e.target.value))}
              aria-label={tr("Month")}
            >
              {months.map((date) => (
                <option key={date.toISOString()} value={isoDay(date).slice(0, 7)}>
                  {monthFormat.format(date)}
                </option>
              ))}
            </select>
            <Link
              href={path(isoDay(next).slice(0, 7))}
              className={buttonVariants({ variant: "outline", size: "icon" })}
              aria-label={tr("Next month")}
            >
              <ArrowRight />
            </Link>
            <Link
              href={path(isoDay(now).slice(0, 7))}
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              {tr("Today")}
            </Link>
            <select
              aria-label={tr("Planning board")}
              value={boardId ?? ""}
              onChange={(e) => router.push(path(month, timeline, e.target.value))}
              className={selectClass + " max-w-48 max-sm:w-[7.5rem]"}
            >
              <option value="">{tr("All boards")}</option>
              {boards.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title}
                </option>
              ))}
            </select>
            <div className="ml-auto flex gap-1 max-sm:[&_svg]:hidden">
              <Link
                href={path(month, false)}
                className={buttonVariants({
                  variant: timeline ? "ghost" : "secondary",
                  size: "sm",
                })}
              >
                <CalendarRange />
                {tr("Calendar")}
              </Link>
              <Link
                href={path(month, true)}
                className={buttonVariants({
                  variant: timeline ? "secondary" : "ghost",
                  size: "sm",
                })}
              >
                <ListTree />
                {tr("Timeline")}
              </Link>
            </div>
          </div>
          <div className="overflow-x-auto rounded-xl border bg-card shadow-xs">
            {!timeline ? (
              <>
                <SmallCalendar key={month + (boardId ?? "")} plan={plan} days={days} />
                <div className="hidden grid-cols-7 md:grid">
                  {[
                    tr("Mon"),
                    tr("Tue"),
                    tr("Wed"),
                    tr("Thu"),
                    tr("Fri"),
                    tr("Sat"),
                    tr("Sun"),
                  ].map((d) => (
                    <div key={d} className="bg-muted/60 p-2 text-center text-xs font-medium">
                      {d}
                    </div>
                  ))}
                  {days.map((d) => (
                    <section
                      key={d}
                      aria-label={d}
                      className={cn(
                        "min-h-28 min-w-0 space-y-1 border-t border-r p-1.5",
                        !d.startsWith(month) && "bg-muted/40 text-muted-foreground",
                        d === isoDay(now) && "bg-primary/5 ring-1 ring-primary ring-inset"
                      )}
                    >
                      <span
                        className={cn(
                          "inline-grid size-6 place-items-center rounded-full text-xs tabular-nums",
                          d === isoDay(now) && "bg-primary text-primary-foreground"
                        )}
                      >
                        {Number(d.slice(8))}
                      </span>
                      {tasks
                        .filter((t) =>
                          [cell(t.dueDate), cell(t.plannedAt), cell(t.repeatAt)].includes(d)
                        )
                        .map((t) => (
                          <Link
                            key={t.id}
                            prefetch={false}
                            href={"/tasks/" + t.id}
                            title={t.title}
                            className={cn(
                              "block truncate rounded px-1.5 py-1 text-xs font-medium hover:underline",
                              t.status === "DONE"
                                ? "bg-muted line-through"
                                : cell(t.dueDate) === d
                                  ? "bg-primary/10 text-primary"
                                  : "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200"
                            )}
                          >
                            {cell(t.repeatAt) === d ? "↻ " : cell(t.plannedAt) === d ? "→ " : ""}
                            {t.title}
                          </Link>
                        ))}
                    </section>
                  ))}
                </div>
              </>
            ) : (
              <div className="min-w-[900px] divide-y">
                <div className="grid grid-cols-[16rem_1fr] bg-muted/50 px-3 py-2 text-xs">
                  <b>{tr("Tasks and prerequisites")}</b>
                  <div className="flex">
                    {range.map((d) => (
                      <span key={d} className="flex-1 text-center">
                        {Number(d.slice(-2))}
                      </span>
                    ))}
                  </div>
                </div>
                {visible.map((t) => {
                  const from = t.plannedAt ?? t.dueDate ?? t.repeatAt!;
                  const to = t.dueDate ?? from;
                  const a = Math.max(0, Math.floor((+from - +start) / day));
                  const b = Math.min(width, Math.max(a + 1, Math.floor((+to - +start) / day) + 1));
                  return (
                    <div key={t.id} className="grid grid-cols-[16rem_1fr] items-stretch px-3">
                      <div className="min-w-0 py-3 pr-2">
                        <Link
                          className="block truncate text-sm font-medium hover:underline"
                          href={"/tasks/" + t.id}
                        >
                          {t.title}
                        </Link>
                        {t.links.map(({ target }) => (
                          <Link
                            key={target.id}
                            className="hint block truncate hover:underline"
                            href={"/tasks/" + target.id}
                          >
                            {target.status === "DONE" ? "✓" : "↳"} KAN-{target.ticket?.number} ·{" "}
                            {target.title}
                          </Link>
                        ))}
                      </div>
                      <div className="relative flex items-center">
                        {range.map((d) => (
                          <span
                            key={d}
                            className={cn(
                              "h-full flex-1 border-l",
                              isoDay(now) === d && "bg-amber-400/10"
                            )}
                          />
                        ))}
                        <Link
                          href={"/tasks/" + t.id}
                          className={cn(
                            "absolute h-5 truncate rounded px-1 text-xs leading-5 text-white hover:brightness-110",
                            t.status === "DONE"
                              ? "bg-slate-500"
                              : t.links.some((l) => l.target.status !== "DONE")
                                ? "bg-amber-700"
                                : "bg-teal-700"
                          )}
                          style={{
                            left: (a * 100) / width + "%",
                            width: ((b - a) * 100) / width + "%",
                          }}
                          title={cell(from) + " – " + cell(to)}
                        >
                          KAN-{t.ticket?.number}
                        </Link>
                      </div>
                    </div>
                  );
                })}
                {!visible.length && (
                  <p className="hint p-6">{tr("No scheduled work this month.")}</p>
                )}
              </div>
            )}
          </div>
          <p className="hint">
            {timeline
              ? tr(
                  "Bars run from planned start to due date. Amber indicates unresolved dependencies."
                )
              : tr("Due dates are green. Arrows mark planned starts and recurring tasks.")}
          </p>
        </div>
      </div>
    </>
  );
}

function SmallCalendar({ plan, days }: { plan: Plan; days: string[] }) {
  const tr = useTranslator();
  const { now } = useWorkspace();
  const today = isoDay(now);
  const { tasks, month } = plan;
  const schedule = new Map<string, Plan["tasks"]>();
  for (const t of tasks) {
    for (const date of new Set([cell(t.dueDate), cell(t.plannedAt), cell(t.repeatAt)])) {
      if (!date) continue;
      const list = schedule.get(date) ?? [];
      list.push(t);
      schedule.set(date, list);
    }
  }
  const [selected, setSelected] = useState(() =>
    today.startsWith(month)
      ? today
      : (days.find((d) => d.startsWith(month) && schedule.has(d)) ?? month + "-01")
  );
  const chosen = schedule.get(selected) ?? [];
  const dateLabel = (d: string) =>
    new Date(d).toLocaleDateString(tr.language === "de" ? "de-DE" : "en-GB", {
      timeZone: "UTC",
      weekday: "short",
      day: "numeric",
      month: "long",
    });
  return (
    <div className="md:hidden">
      <div className="grid grid-cols-7 gap-y-1 px-2 py-3">
        {[tr("Mon"), tr("Tue"), tr("Wed"), tr("Thu"), tr("Fri"), tr("Sat"), tr("Sun")].map((d) => (
          <span className="hint py-1 text-center font-medium" key={d}>
            {d}
          </span>
        ))}
        {days.map((d) => {
          const count = schedule.get(d)?.length ?? 0;
          return (
            <button
              type="button"
              className={cn(
                "flex h-11 flex-col items-center justify-center gap-1 rounded-lg text-sm tabular-nums hover:bg-muted",
                !d.startsWith(month) && "text-muted-foreground",
                d === today && "font-semibold ring-1 ring-inset ring-primary/40",
                selected === d && "bg-primary text-primary-foreground hover:bg-primary"
              )}
              key={d}
              aria-pressed={selected === d}
              aria-label={dateLabel(d) + " · " + count + " " + tr("tasks")}
              onClick={() => setSelected(d)}
            >
              {Number(d.slice(8))}
              <span className="flex h-1 justify-center gap-0.5">
                {Array.from({ length: Math.min(count, 3) }, (_, i) => (
                  <i
                    key={i}
                    className={cn(
                      "size-1 rounded-full bg-primary",
                      selected === d && "bg-primary-foreground"
                    )}
                  />
                ))}
              </span>
            </button>
          );
        })}
      </div>
      <section className="space-y-2 border-t p-4" aria-live="polite">
        <h2 className="panel-title">{dateLabel(selected)}</h2>
        {chosen.map((t) => (
          <Link
            className="block rounded-lg bg-muted/50 p-2 text-sm"
            href={"/tasks/" + t.id}
            key={t.id}
          >
            <span className="hint block">
              {cell(t.dueDate) === selected
                ? tr("Due")
                : cell(t.repeatAt) === selected
                  ? tr("Next occurrence")
                  : tr("Planned start")}{" "}
              · KAN-{t.ticket?.number}
            </span>
            <span className={cn("break-words font-medium", t.status === "DONE" && "line-through")}>
              {t.title}
            </span>
          </Link>
        ))}
        {!chosen.length && <p className="hint">{tr("Nothing scheduled on this day.")}</p>}
      </section>
    </div>
  );
}
