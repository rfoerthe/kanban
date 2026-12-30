"use client";
import { useTranslator } from "@/features/i18n/locale";

import { useState } from "react";
import Form from "next/form";
import Link from "next/link";
import { Download, ChartNoAxesCombined } from "lucide-react";
import { PageHeader, useWorkspace } from "@/components/workspace";
import { Button, buttonVariants } from "@/components/ui/button";
import { selectClass } from "@/components/feedback";
import type { Report } from "./queries";
import type { Metrics } from "./metrics";

function duration(days: number | null) {
  if (days === null) return "—";
  if (days < 1 / 24) return Math.round(days * 1440) + " min";
  return days < 1 ? (days * 24).toFixed(1) + " h" : days.toFixed(1) + " d";
}

const series = [
  ["delivered", "Completed to date", "#0d9488"],
  ["active", "In progress", "#5483d9"],
  ["planned", "Planned", "#94a3b8"],
] as const;
function FlowChart({ daily }: { daily: Metrics["daily"] }) {
  const tr = useTranslator();

  const [index, setIndex] = useState<number | null>(null);
  const max = Math.max(1, ...daily.map((d) => d.delivered + d.active + d.planned));
  const x = (i: number) => (i * 600) / (daily.length - 1);
  const y = (n: number) => 180 - (n * 172) / max;
  const selected = Math.min(index ?? daily.length - 1, daily.length - 1);
  const row = daily[selected] ?? daily[daily.length - 1];
  const point = (i: number, n: number) =>
    [x(i), y(series.slice(0, n).reduce((sum, [key]) => sum + daily[i][key], 0))].join(",");
  return (
    <section className="panel space-y-3">
      <div className="tool-row justify-between">
        <h2 className="panel-title">{tr("Cumulative flow")}</h2>
        <span className="hint">{row.date}</span>
      </div>
      <div className="tool-row">
        {series.map(([key, name, color]) => (
          <span className="tool-row text-xs" key={key}>
            <i className="size-2 rounded-full" style={{ background: color }} />
            {tr(name)} <b>{row[key]}</b>
          </span>
        ))}
      </div>
      <svg
        role="img"
        aria-label={tr("Daily workflow distribution")}
        viewBox="0 0 600 190"
        className="w-full"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setIndex(
            Math.max(
              0,
              Math.min(
                daily.length - 1,
                Math.round(((e.clientX - r.left) / r.width) * (daily.length - 1))
              )
            )
          );
        }}
        onPointerLeave={() => setIndex(null)}
      >
        {[0, 1, 2, 3, 4].map((n) => (
          <line
            key={n}
            x1={0}
            x2={600}
            y1={y((n * max) / 4)}
            y2={y((n * max) / 4)}
            stroke="currentColor"
            opacity=".1"
          />
        ))}
        {series.map(([key, , color], n) => (
          <polygon
            key={key}
            fill={color}
            fillOpacity=".87"
            points={[
              ...daily.map((_, i) => point(i, n + 1)),
              ...daily.map((_, i) => point(i, n)).reverse(),
            ].join(" ")}
          />
        ))}
        <line
          x1={x(selected)}
          x2={x(selected)}
          y1={4}
          y2={184}
          stroke="currentColor"
          strokeDasharray="4 4"
        />
      </svg>
      <input
        aria-label={tr("Snapshot date")}
        className="h-1 w-full accent-primary"
        type="range"
        min={0}
        max={daily.length - 1}
        value={selected}
        onChange={(e) => setIndex(Number(e.target.value))}
      />
      <div className="hint flex justify-between">
        <span>{daily[0].date}</span>
        <span>{daily.at(-1)?.date}</span>
      </div>
    </section>
  );
}

function CycleChart({ m }: { m: Metrics }) {
  const tr = useTranslator();

  const max = Math.max(0.00001, ...m.cycles.map((c) => c.days ?? 0));
  const index = new Map(m.daily.map(({ date }, i) => [date, i]));
  const height = (d: number) => 180 - (d / max) * 160;
  return (
    <section className="panel space-y-3">
      <h2 className="panel-title">{tr("Cycle time by completion date")}</h2>
      <div className="tool-row text-xs">
        <span>P50 · {duration(m.median)}</span>
        <span>P85 · {duration(m.p85)}</span>
        <span>P95 · {duration(m.p95)}</span>
      </div>
      {m.measured ? (
        <svg
          role="img"
          className="w-full"
          aria-label={tr("Cycle time scatter plot")}
          viewBox="0 0 600 190"
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <line
              key={i}
              x1={0}
              x2={600}
              y1={height((i * max) / 4)}
              y2={height((i * max) / 4)}
              stroke="currentColor"
              opacity=".15"
            />
          ))}
          {m.p85 !== null && (
            <line
              x1={0}
              x2={600}
              y1={height(m.p85)}
              y2={height(m.p85)}
              stroke="#d97706"
              strokeDasharray="6 4"
            />
          )}
          {m.cycles.map(
            (c, i) =>
              c.days !== null && (
                <circle
                  key={i}
                  fill="#0d9488"
                  fillOpacity=".8"
                  cx={6 + ((index.get(c.date) ?? 0) * 588) / (m.daily.length - 1)}
                  cy={height(c.days)}
                  r={5}
                >
                  <title>{c.title + " · " + c.date + " · " + duration(c.days)}</title>
                </circle>
              )
          )}
        </svg>
      ) : (
        <p className="hint py-8">{tr("Complete a started task to measure cycle time.")}</p>
      )}
      <p className="hint">
        {m.measured} {tr("measured ·")} {m.throughput} {tr("completed")}
      </p>
    </section>
  );
}

function Bars({
  title,
  items,
  times = false,
}: {
  title: string;
  items: [string, number][];
  times?: boolean;
}) {
  const tr = useTranslator();

  const max = Math.max(...items.map(([, v]) => v), 0.00001);
  return (
    <section className="panel space-y-4">
      <h2 className="panel-title">{title}</h2>
      <div className="max-h-64 space-y-3 overflow-y-auto">
        {items.map(([name, value]) => (
          <div key={name}>
            <div className="mb-1 flex justify-between gap-2 text-sm">
              <span className="truncate" title={name}>
                {name}
              </span>
              <span className="whitespace-nowrap tabular-nums">
                {times ? duration(value) : value}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-teal-600"
                style={{ width: (100 * value) / max + "%" }}
              />
            </div>
          </div>
        ))}
        {!items.length && <p className="hint">{tr("No observations in this period.")}</p>}
      </div>
    </section>
  );
}

export function Analytics({ data }: { data: Report }) {
  const tr = useTranslator();

  const { boards } = useWorkspace();
  const { board, days, metrics: m } = data;
  const params = new URLSearchParams({ days: String(days) });
  if (board) params.set("board", board.id);
  const maxLate = Math.max(1, ...m.daily.map((d) => d.late));
  return (
    <>
      <PageHeader title={tr("Analytics")}>
        {["csv", "xlsx"].map((format) => (
          <a
            key={format}
            href={"/api/export/" + format + "?" + params.toString()}
            className={buttonVariants({ size: "sm", variant: "outline" })}
          >
            <Download />
            {format.toUpperCase()}
          </a>
        ))}
      </PageHeader>
      <div className="workspace-body">
        <div className="mx-auto max-w-7xl space-y-4">
          <Form action="/analytics" className="tool-row">
            <select
              className={selectClass + " max-w-56"}
              aria-label={tr("Report board")}
              defaultValue={board?.id ?? ""}
              name="board"
            >
              <option value="">{tr("All boards")}</option>
              {boards.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title}
                </option>
              ))}
            </select>
            <select name="days" className={selectClass} aria-label={tr("Days")} defaultValue={days}>
              {[7, 14, 30, 90, 180].map((n) => (
                <option key={n} value={n}>
                  {n} {tr("days")}
                </option>
              ))}
            </select>
            <Button type="submit" variant="outline">
              <ChartNoAxesCombined />
              {tr("Apply")}
            </Button>
          </Form>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              [tr("Work in progress"), m.wip],
              [tr("Throughput"), m.throughput],
              [tr("Median work item age"), duration(m.age)],
              [tr("Median cycle time"), duration(m.median)],
            ].map(([label, value]) => (
              <div className="panel" key={label}>
                <p className="hint">{label}</p>
                <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
              </div>
            ))}
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            <FlowChart daily={m.daily} />
            <CycleChart m={m} />
          </div>
          <div className="panel grid gap-4 text-sm sm:grid-cols-2 xl:grid-cols-4">
            <div>
              <p className="hint">{tr("Median lead time")}</p>
              {duration(m.lead)}
            </div>
            <div>
              <p className="hint">{tr("Waiting across all tasks")}</p>
              {duration(m.waiting)}
            </div>
            <div>
              <p className="hint">
                {tr("Expected cycle · P")}
                {board?.slePercent ?? 85}
              </p>
              {duration(m.expected)}
              {board?.sleDays ? " / " + board.sleDays + " d" : ""}
            </div>
            <div>
              <p className="hint">{tr("Time to finish current WIP at this rate")}</p>
              {m.forecast ? m.forecast + " d" : "—"}
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <Bars title={tr("Time by stage")} items={m.dwell} times />
            <Bars title={tr("Open work by assignee")} items={m.load} />
            <Bars title={tr("Blocked time by reason")} items={m.blocks} times />
            <Bars title={tr("Frequent blockers")} items={m.reasons} />
            <section className="panel">
              <h2 className="panel-title">{tr("Overdue tasks per day")}</h2>
              <div className="mt-4 flex h-28 items-end gap-px">
                {m.daily.map((d) => (
                  <div
                    className="min-w-0 flex-1 rounded-t-sm bg-amber-500"
                    style={{ height: Math.max(1, (d.late / maxLate) * 100) + "%" }}
                    key={d.date}
                    title={d.date + " · " + d.late}
                  />
                ))}
              </div>
              <div className="hint mt-2 flex justify-between">
                <span>{m.daily[0].date}</span>
                <span>{m.daily.at(-1)?.date}</span>
              </div>
            </section>
            <section className="panel">
              <h2 className="panel-title">{tr("Oldest active work")}</h2>
              <div className="mt-3 max-h-64 space-y-2 overflow-auto">
                {m.ages.map((a) => (
                  <Link
                    className="flex justify-between gap-2 text-sm hover:underline"
                    key={a.id}
                    href={"/tasks/" + a.id}
                  >
                    <span className="truncate">{a.title}</span>
                    <span className="whitespace-nowrap">{duration(a.days)}</span>
                  </Link>
                ))}
                {!m.ages.length && <p className="hint">{tr("No work in progress.")}</p>}
              </div>
            </section>
          </div>
          <p className="hint">
            {tr(
              "UTC day boundaries. Unknown starts are excluded from durations. Reopening starts a new cycle. Forecast assumes constant throughput and no new work."
            )}
          </p>
        </div>
      </div>
    </>
  );
}
