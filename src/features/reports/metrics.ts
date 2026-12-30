export const day = 86400000;
export const isoDay = (date: Date | number) => new Date(date).toISOString().slice(0, 10);
export function percentile(values: number[], p: number) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil((sorted.length * p) / 100) - 1)];
}
interface Sample {
  id: string;
  title: string;
  createdAt: Date;
  dueDate: Date | null;
  archivedAt: Date | null;
  startedAt: Date | null;
  status: string;
  ticket: { number: number } | null;
  column: { category: string; boardId: string } | null;
  assignee: { username: string } | null;
  people: { user: { username: string } }[];
  stages: {
    boardId: string | null;
    title: string;
    category: string;
    waiting: boolean;
    enteredAt: Date;
    leftAt: Date | null;
    startedAt: Date | null;
    finished: boolean;
  }[];
  blocks: { reason: string; start: Date; end: Date | null }[];
  history: { createdAt: Date; oldValue: unknown }[];
}
function increment(map: Map<string, number>, key: string, n = 1) {
  map.set(key, (map.get(key) ?? 0) + n);
}
const ordered = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1]);
export function calculate(tasks: Sample[], days: number, now: Date, boardId?: string, sle = 85) {
  const start = Date.parse(isoDay(now)) - (days - 1) * day;
  const stop = +now;
  const daily = Array.from({ length: days }, (_, i) => ({
    date: isoDay(start + i * day),
    planned: 0,
    active: 0,
    done: 0,
    late: 0,
    throughput: 0,
    delivered: 0,
  }));
  const cycles: {
    id: string;
    number: number | undefined;
    title: string;
    date: string;
    days: number | null;
    lead: number;
  }[] = [];
  const ages: { id: string; title: string; days: number | null }[] = [];
  const load = new Map<string, number>(),
    dwell = new Map<string, number>(),
    reasons = new Map<string, number>(),
    blocks = new Map<string, number>();
  let waiting = 0;
  for (const task of tasks) {
    const current = !boardId || task.column?.boardId === boardId;
    if (current && !task.archivedAt && task.status === "OPEN") {
      const names = new Set(
        [task.assignee?.username, ...task.people.map((p) => p.user.username)].filter(
          (name): name is string => !!name
        )
      );
      for (const name of names.size ? names : ["—"]) increment(load, name);
      if (task.column ? task.column.category === "IN_PROGRESS" : task.startedAt)
        ages.push({
          id: task.id,
          title: task.title,
          days: task.startedAt ? Math.max(0, stop - Number(task.startedAt)) / day : null,
        });
    }
    for (const block of task.blocks) {
      // A block can span a board transfer. Attribute only the overlapping intervals.
      const begin = Math.max(start, +block.start);
      const end = Math.min(stop, Number(block.end ?? now));
      const duration = boardId
        ? task.stages.reduce(
            (sum, visit) =>
              visit.boardId !== boardId
                ? sum
                : sum +
                  Math.max(
                    0,
                    Math.min(end, Number(visit.leftAt ?? now)) - Math.max(begin, +visit.enteredAt)
                  ),
            0
          )
        : end - begin;
      if (duration > 0) {
        increment(blocks, block.reason, duration / day);
        increment(reasons, block.reason);
      }
    }
    for (const visit of task.stages) {
      if (boardId && visit.boardId !== boardId) continue;
      const from = +visit.enteredAt;
      const to = visit.leftAt ? +visit.leftAt : stop + 1;
      if (from > stop || to < start) continue;
      if (visit.finished && from >= start) {
        daily[Math.floor((from - start) / day)].throughput++;
        cycles.push({
          id: task.id,
          number: task.ticket?.number,
          title: task.title,
          date: isoDay(from),
          days: visit.startedAt ? Math.max(0, from - Number(visit.startedAt)) / day : null,
          lead: Math.max(0, from - Number(task.createdAt)) / day,
        });
      }
      if (visit.category !== "DONE" && visit.category !== "CANCELLED") {
        const duration = Math.max(0, Math.min(stop, to) - Math.max(start, from)) / day;
        increment(dwell, visit.title, duration);
        if (visit.waiting) waiting += duration;
      }
      for (let i = Math.max(0, Math.floor((from - start) / day)); i < days; i++) {
        const snapshot = Math.min(stop, start + (i + 1) * day - 1);
        if (snapshot >= to) break;
        const row = daily[i];
        if (visit.category === "DONE") {
          row.done++;
          continue;
        }
        if (visit.category === "CANCELLED") continue;
        if (visit.category === "IN_PROGRESS") row.active++;
        else row.planned++;
        const nextEdit = task.history.find((h) => Number(h.createdAt) > snapshot);
        const due = nextEdit
          ? typeof nextEdit.oldValue === "string"
            ? nextEdit.oldValue
            : null
          : task.dueDate && isoDay(task.dueDate);
        if (due && due < row.date) row.late++;
      }
    }
  }
  // Finishing a cycle is a delivery even when the card is later archived or reopened.
  let delivered = 0;
  for (const row of daily) {
    delivered += row.throughput;
    row.delivered = delivered;
  }
  const measured = cycles.flatMap((c) => (c.days === null ? [] : [c.days]));
  const agesKnown = ages.flatMap((a) => (a.days === null ? [] : [a.days]));
  const count = cycles.length;
  return {
    daily,
    waiting,
    load: ordered(load),
    dwell: ordered(dwell),
    blocks: ordered(blocks),
    reasons: ordered(reasons),
    cycles: cycles.sort((a, b) => a.date.localeCompare(b.date)),
    ages: ages.sort((a, b) => (b.days ?? -1) - (a.days ?? -1)),
    wip: ages.length,
    throughput: count,
    age: percentile(agesKnown, 50),
    median: percentile(measured, 50),
    p85: percentile(measured, 85),
    p95: percentile(measured, 95),
    expected: percentile(measured, sle),
    lead: percentile(
      cycles.map((c) => c.lead),
      50
    ),
    measured: measured.length,
    forecast: count && ages.length ? Math.ceil((ages.length * days) / count) : null,
  };
}
export type Metrics = ReturnType<typeof calculate>;
