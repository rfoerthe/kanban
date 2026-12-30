import "server-only";
import writeExcelFile from "write-excel-file/node";
import { isoDay, day, type Metrics } from "./metrics";

export function reportRows(m: Metrics) {
  return [
    [
      "Date (UTC)",
      "Planned",
      "In progress",
      "Done",
      "Overdue",
      "Completed",
      "Cumulative deliveries",
    ],
    ...m.daily.map((d) => [d.date, d.planned, d.active, d.done, d.late, d.throughput, d.delivered]),
    [],
    ["Ticket", "Title", "Completion", "Cycle days", "Lead days"],
    ...m.cycles.map((c) => ["KAN-" + c.number, c.title, c.date, c.days ?? "", c.lead]),
    [],
    ["Active task", "Age in days"],
    ...m.ages.map((a) => [a.title, a.days ?? ""]),
    [],
    ["Stage", "Total days"],
    ...m.dwell,
    [],
    ["Assignee", "Open"],
    ...m.load,
    [],
    ["Block reason", "Total days"],
    ...m.blocks,
    [],
    ["Block reason", "Occurrences"],
    ...m.reasons,
    [],
    ["WIP", "Throughput", "P50 days", "P85 days", "P95 days", "Waiting days", "Forecast days"],
    [m.wip, m.throughput, m.median ?? "", m.p85 ?? "", m.p95 ?? "", m.waiting, m.forecast ?? ""],
  ];
}
export function csv(rows: (string | number)[][]) {
  return (
    "\uFEFF" +
    rows
      .map((row) =>
        row
          .map((cell) => {
            const raw = String(cell);
            const safe =
              typeof cell === "string" && /^[\s\u0000-\u001f]*[=+@-]/.test(raw) ? "'" + raw : raw;
            return '"' + safe.replaceAll('"', '""') + '"';
          })
          .join(",")
      )
      .join("\r\n") +
    "\r\n"
  );
}
export async function workbook(rows: (string | number)[][]) {
  const cells = rows.map((row, i) =>
    row.map((value) =>
      typeof value === "string" && (i === 0 || rows[i - 1].length === 0)
        ? { value, fontWeight: "bold" as const }
        : value
    )
  );
  return new Uint8Array(
    await writeExcelFile(cells, {
      columns: [24, 38, 20, 20, 20, 20, 20].map((width) => ({ width })),
    }).toBuffer()
  );
}

function fold(line: string) {
  let buf = "";
  let bytes = 0;
  for (const character of line) {
    const n = Buffer.byteLength(character);
    if (bytes + n > 75) {
      buf += "\r\n ";
      bytes = 1;
    }
    buf += character;
    bytes += n;
  }
  return buf;
}
function escapeIcal(s: string) {
  return s.replace(/([\\;,])/g, "\\$1").replace(/\r\n|\n|\r/g, "\\n");
}
const dayKey = (date: Date | number) => isoDay(date).replaceAll("-", "");
export function calendar(
  tasks: { id: string; title: string; dueDate: Date | null; updatedAt: Date }[]
) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Kanban//Workspace//EN",
    "CALSCALE:GREGORIAN",
  ];
  for (const t of tasks) {
    if (!t.dueDate) continue;
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + escapeIcal(t.id) + "@kanban",
      "DTSTAMP:" + t.updatedAt.toISOString().replaceAll(/[-:]/g, "").slice(0, 15) + "Z",
      "DTSTART;VALUE=DATE:" + dayKey(t.dueDate),
      "DTEND;VALUE=DATE:" + dayKey(+t.dueDate + day),
      "SUMMARY:" + escapeIcal(t.title),
      "END:VEVENT"
    );
  }
  return [...lines, "END:VCALENDAR", ""].map(fold).join("\r\n");
}
