import type { InValue } from "@libsql/client";
import { ruleSchema } from "../../src/features/automation/schemas";
import { groupsSchema } from "../../src/features/boards/schemas";
import { defaultView, viewSchema } from "../../src/features/boards/views";
import { columnStatus, completion } from "../../src/features/tasks/lifecycle";
import type { TaskEventType, TaskStatus } from "../../src/generated/prisma/enums";
import { calendar, day, generator, nextMaintenance } from "./calendar";
import { finished, managers, mentions, people } from "./content";
import type { Board, Card, Content, Idea } from "./content";

// Every record of the demo data starts with this. Replacing and removing rely on it.
export const prefix = "crm-demo-";
const id = (...parts: string[]) => prefix + parts.join("-").replaceAll(".", "-");
export const userId = (username: string) => id(username);

// Parents first, because references are checked after every statement.
export const tables = [
  "User",
  "Team",
  "TeamMember",
  "Board",
  "Column",
  "BoardTeam",
  "BoardMember",
  "Favorite",
  "Label",
  "Automation",
  "SavedView",
  "Task",
  "TaskLabel",
  "TaskPerson",
  "TaskLink",
  "StageVisit",
  "BlockPeriod",
  "ChecklistItem",
  "WorkLog",
  "Attachment",
  "TaskComment",
  "TaskHistory",
  "Notice",
] as const;
export type Row = Record<string, InValue>;
export type Rows = Record<(typeof tables)[number], Row[]>;

// Prisma compares timestamps as text in exactly this form.
const iso = (date: Date | null) => date && date.toISOString().replace("Z", "+00:00");
const json = (value: unknown) => (value == null ? null : JSON.stringify(value));

// The usual sequence of several entries on one day.
const phases = [
  "create",
  "describe",
  "assign",
  "unblock",
  "check",
  "log",
  "move",
  "block",
  "discuss",
] as const;
interface Step {
  on: number;
  phase: (typeof phases)[number];
  run: (at: Date) => void;
  planned?: (at: Date) => void;
}
type Event = [type: TaskEventType, oldValue?: unknown, newValue?: unknown];

interface Live {
  id: string;
  card: Card | Idea;
  board: Board | null;
  column: Board["columns"][number] | null;
  position: number;
  status: TaskStatus;
  createdAt: Date;
  startedAt: Date | null;
  completedAt: Date | null;
  archivedAt: Date | null;
  assignee: string | null;
  followers: Set<string>;
  block: Row | null;
  visit: Row | null;
  version: number;
  updatedAt: Date;
  updatedBy: string | null;
  serials: Map<string, number>;
}

// Turns the files into database rows and replays every card the way the
// application would have recorded it. No row is dated after `now`.
export function build(content: Content, hashes: Map<string, string>, now = new Date()): Rows {
  const { date, moment } = calendar(now);
  const rows = Object.fromEntries(tables.map((table) => [table, [] as Row[]])) as Rows;
  const began = iso(date(-140));
  const cleared = iso(moment(-1, 0));

  for (const team of content.teams) {
    rows.Team.push({ id: id(team.id), title: team.title });
    for (const { username, firstName, lastName } of team.people) {
      const passwordHash = hashes.get(username);
      if (!passwordHash) throw new Error("Missing password for " + username);
      const user = { id: userId(username), username, firstName, lastName, passwordHash };
      rows.User.push({ ...user, role: "USER", createdAt: began });
      rows.TeamMember.push({ teamId: id(team.id), userId: user.id });
    }
  }
  for (const board of content.boards) describe(board);

  function columnId(board: Board, title: string) {
    return id(board.id, "column", String(board.columns.findIndex((c) => c.title === title) + 1));
  }
  function labelId(board: Board, name: string) {
    return id(board.id, "label", String(Object.keys(board.labels).indexOf(name) + 1));
  }

  function describe(board: Board) {
    const boardId = id(board.id);
    const groups = board.groups.map((group) => ({
      ...group,
      columns: group.columns.map((title) => columnId(board, title)),
    }));
    rows.Board.push({
      id: boardId,
      title: board.title,
      visibility: "RESTRICTED",
      wipLimit: board.wipLimit ?? null,
      hardLimit: board.hardLimit ?? false,
      sleDays: board.sleDays ?? null,
      slePercent: board.slePercent ?? 85,
      archiveDays: board.archiveDays ?? null,
      definitionOfDone: board.definitionOfDone ?? null,
      wipGroups: json(groupsSchema.parse(groups)),
      createdAt: began,
      updatedAt: began,
    });
    board.columns.forEach((column, position) =>
      rows.Column.push({
        id: columnId(board, column.title),
        boardId,
        title: column.title,
        category: column.category,
        position,
        wipLimit: column.wipLimit ?? null,
        hardLimit: column.hardLimit ?? false,
        entryPolicy: column.entryPolicy ?? null,
        exitPolicy: column.exitPolicy ?? null,
        allowedFrom: json(column.allowedFrom?.map((title) => columnId(board, title))),
        requireReady: column.requireReady ?? false,
        waiting: column.waiting ?? false,
      })
    );
    for (const [team, role] of Object.entries(board.teams))
      rows.BoardTeam.push({ boardId, teamId: id(team), role });
    for (const username of managers(board))
      rows.BoardMember.push({ boardId, userId: userId(username), role: "MANAGER" });
    for (const team of content.teams.filter((t) => board.favorites.includes(t.id)))
      for (const { username } of team.people)
        rows.Favorite.push({ userId: userId(username), boardId });
    for (const [name, color] of Object.entries(board.labels))
      rows.Label.push({
        id: labelId(board, name),
        scope: "board:" + boardId,
        name,
        nameKey: name.toLowerCase(),
        color,
      });
    board.rules.forEach(({ column, priority = null, trigger, action, value }, index) =>
      rows.Automation.push({
        id: id(board.id, "rule", String(index + 1)),
        boardId,
        ...ruleSchema.parse({
          trigger,
          columnId: column ? columnId(board, column) : null,
          priority,
          action,
          value: action === "ASSIGN" ? userId(value) : value,
        }),
      })
    );
    board.views.forEach(({ title, by, shared, filters }, index) => {
      const { label, assignee } = filters;
      const named = people(content).some(({ username }) => username === assignee);
      const view = viewSchema.parse({
        ...defaultView,
        ...filters,
        ...(label && { label: labelId(board, label) }),
        ...(assignee && named && { assignee: userId(assignee) }),
      });
      rows.SavedView.push({
        id: id(board.id, "view", String(index + 1)),
        userId: userId(by),
        boardId,
        shared,
        title,
        filters: json(view),
      });
    });
  }

  function serial(live: Live, kind: string) {
    const number = (live.serials.get(kind) ?? 0) + 1;
    live.serials.set(kind, number);
    return `${live.id}-${kind}-${String(number).padStart(3, "0")}`;
  }

  // Mirrors the application: history, version and inbox always change together.
  function record(
    live: Live,
    at: Date,
    actor: string | null,
    events: Event[],
    { edit = true, text = "" } = {}
  ) {
    const actorName = actor ?? "Automation";
    for (const [eventType, oldValue, newValue] of events)
      rows.TaskHistory.push({
        id: serial(live, "event"),
        taskId: live.id,
        actorId: actor && userId(actor),
        actorName,
        eventType,
        oldValue: json(oldValue),
        newValue: json(newValue),
        createdAt: iso(at),
      });
    if (edit) {
      live.version++;
      live.updatedAt = at;
      live.updatedBy = actor;
    }
    // Two weeks of messages are enough for an inbox. Yesterday morning everyone cleared theirs.
    if (at < date(-10)) return;
    const mentioned = new Set(mentions(text));
    const receivers = new Set([...live.followers, ...mentioned]);
    if (live.assignee) receivers.add(live.assignee);
    if (actor) receivers.delete(actor);
    const kind = events.some(([type]) => type === "ASSIGNEE_CHANGED")
      ? "ASSIGNEE_CHANGED"
      : events[0][0];
    for (const username of receivers)
      rows.Notice.push({
        id: serial(live, "notice"),
        userId: userId(username),
        taskId: live.id,
        kind: mentioned.has(username) ? "MENTION" : kind,
        actor: actorName,
        createdAt: iso(at),
        readAt: at < date(-1) ? cleared : null,
      });
  }

  // The number of active cards per column at the current point of the replay.
  const occupied = new Map<string, number>();
  function enter(live: Live, column: Live["column"]) {
    const count = (by: number) => {
      if (!live.board || !live.column) return 0;
      const key = columnId(live.board, live.column.title);
      const before = occupied.get(key) ?? 0;
      occupied.set(key, before + by);
      return before;
    };
    if (live.visit) count(-1);
    live.column = column;
    live.position = count(1);
  }
  function placement({ board, column, position }: Live) {
    if (!board || !column) return null;
    return {
      boardId: id(board.id),
      board: board.title,
      category: column.category,
      columnId: columnId(board, column.title),
      column: column.title,
      position,
    };
  }
  function visit(live: Live, at: Date, completed = false) {
    const { board, column } = live;
    if (live.visit) live.visit.leftAt = iso(at);
    live.visit = {
      id: serial(live, "visit"),
      taskId: live.id,
      boardId: board && id(board.id),
      columnId: board && column && columnId(board, column.title),
      title: column?.title ?? "Backlog",
      category: column?.category ?? live.status,
      waiting: column?.waiting ?? false,
      enteredAt: iso(at),
      leftAt: null,
      startedAt: iso(live.startedAt),
      finished: completed,
    };
    rows.StageVisit.push(live.visit);
  }

  // All cards share one timeline, so that positions match the cards of that day.
  const timeline: { at: Date; run: (at: Date) => void }[] = [];
  function schedule(live: Live, steps: Step[]) {
    const next = generator(live.id);
    steps.sort((a, b) => a.on - b.on || phases.indexOf(a.phase) - phases.indexOf(b.phase));
    for (const on of new Set(steps.map((step) => step.on))) {
      const today = steps.filter((step) => step.on === on);
      // New cards come early in the day. A link can then rely on both of its cards.
      const shares = today
        .map(({ phase }) => (phase === "create" ? 0.3 * next() : 0.3 + 0.7 * next()))
        .sort((a, b) => a - b);
      today.forEach(({ run, planned }, index) => {
        const at = moment(on, shares[index]);
        timeline.push({ at, run });
        planned?.(at);
      });
    }
  }

  const lives: Live[] = [];
  function begin(board: Board | null, card: Card | Idea) {
    const live: Live = {
      id: id(board?.id ?? "backlog", "card", card.id),
      card,
      board,
      column: null,
      position: 0,
      status: "OPEN",
      createdAt: now,
      startedAt: null,
      completedAt: null,
      archivedAt: null,
      assignee: null,
      followers: new Set(),
      block: null,
      visit: null,
      version: 0,
      updatedAt: now,
      updatedBy: null,
      serials: new Map(),
    };
    lives.push(live);
    return live;
  }
  const assigned = (username: string): Event => [
    "ASSIGNEE_CHANGED",
    null,
    { id: userId(username), username },
  ];
  function create(live: Live, at: Date, creator: string | null, assignee?: string) {
    const { title, priority } = live.card;
    live.createdAt = at;
    live.assignee = assignee ?? null;
    enter(live, live.board?.columns[0] ?? null);
    visit(live, at);
    record(live, at, creator, [
      ["CREATED", null, { title, status: live.status, priority, placement: placement(live) }],
      ...(assignee ? [assigned(assignee)] : []),
    ]);
  }
  function comments(live: Live): Step[] {
    return live.card.comments.map(({ by, on, text }) => ({
      on,
      phase: "discuss",
      run(at) {
        const commentId = serial(live, "comment");
        rows.TaskComment.push({
          id: commentId,
          taskId: live.id,
          authorId: userId(by),
          authorName: by,
          body: text,
          createdAt: iso(at),
          updatedAt: iso(at),
        });
        record(live, at, by, [["COMMENT_ADDED", null, { commentId }]], { edit: false, text });
      },
    }));
  }

  function planCard(board: Board, card: Card) {
    const live = begin(board, card);
    const steps = comments(live);
    const add = (on: number, phase: Step["phase"], run: Step["run"], planned?: Step["planned"]) =>
      steps.push({ on, phase, run, planned });
    const column = (title: string) => board.columns.find((c) => c.title === title)!;
    const creator = card.creator === "Automation" ? null : (card.creator ?? board.owner);
    const worker = card.assignee ?? creator ?? board.owner;
    const start = card.flow.find(([, title]) => column(title).category === "IN_PROGRESS")?.[0];
    const end = finished(board, card);

    // Work is pulled. Only cards that nobody started yet are assigned in advance.
    const advance = start === undefined ? card.assignee : undefined;
    add(card.created, "create", (at) => create(live, at, creator, advance));
    if (start !== undefined && card.assignee)
      add(start, "assign", (at) => {
        live.assignee = worker;
        record(live, at, worker, [assigned(worker)]);
      });
    for (const username of card.people)
      add(start ?? card.created, "assign", (at) => {
        rows.TaskPerson.push({ taskId: live.id, userId: userId(username), kind: "ASSIGNEE" });
        live.followers.add(username);
        record(live, at, start === undefined ? creator : worker, [["PARTICIPANT"]]);
      });
    for (const username of card.watchers) {
      rows.TaskPerson.push({ taskId: live.id, userId: userId(username), kind: "WATCH" });
      live.followers.add(username);
    }

    const { project, estimate, planned, fields, repeat, template } = card;
    if (project || estimate || planned !== undefined || fields.length || repeat || template)
      add(card.created, "describe", (at) => record(live, at, creator, [["DETAILS"]]));
    for (const name of card.labels)
      add(card.created, "describe", (at) => {
        const label = { id: labelId(board, name), name, color: board.labels[name] };
        rows.TaskLabel.push({ taskId: live.id, labelId: label.id });
        const scope = "board:" + id(board.id);
        record(live, at, creator, [["LABEL_ADDED", null, { ...label, scope }]]);
      });
    const link = (key: string, kind: "PARENT" | "DEPENDS") => {
      const target = board.tasks.find((c) => c.id === key)!;
      add(Math.max(card.created, target.created), "describe", (at) => {
        rows.TaskLink.push({ taskId: live.id, targetId: id(board.id, "card", key), kind });
        record(live, at, creator, [["LINK", null, kind]]);
      });
    };
    if (card.parent) link(card.parent, "PARENT");
    for (const key of card.depends) link(key, "DEPENDS");

    const items: Row[] = [];
    const checked = card.checked ?? (end === null ? 0 : card.checklist.length);
    const first = start ?? card.created;
    card.checklist.forEach((title, index) => {
      add(card.created, "describe", (at) => {
        const item = { id: serial(live, "item"), taskId: live.id, title, done: false };
        items[index] = { ...item, createdAt: iso(at) };
        rows.ChecklistItem.push(items[index]);
        record(live, at, creator, [["CHECKLIST", null, title]]);
      });
      if (index >= checked) return;
      const share = (index + 1) / (checked + 1);
      add(first + Math.round(((end ?? 0) - first) * share), "check", (at) => {
        items[index].done = true;
        record(live, at, worker, [["CHECKLIST"]]);
      });
    });

    for (const { from, to, reason } of card.blocked) {
      add(from, "block", (at) => {
        const block = { id: serial(live, "block"), taskId: live.id, reason, start: iso(at) };
        live.block = { ...block, end: null };
        rows.BlockPeriod.push(live.block);
        record(live, at, worker, [["BLOCKED", null, reason]]);
      });
      if (to !== undefined)
        add(to, to === from ? "discuss" : "unblock", (at) => {
          live.block!.end = iso(at);
          live.block = null;
          record(live, at, worker, [["UNBLOCKED", null, reason]]);
        });
    }
    for (const { by = worker, on, minutes, note } of card.time)
      add(on, "log", (at) => {
        rows.WorkLog.push({
          id: serial(live, "log"),
          taskId: live.id,
          userId: userId(by),
          minutes,
          note,
          createdAt: iso(at),
        });
        record(live, at, by, [["TIME_LOGGED", null, minutes + " min"]]);
      });
    for (const { by = worker, on, name, content: text } of card.attachments)
      add(on, "discuss", (at) => {
        const bytes = Buffer.from(text, "utf8");
        rows.Attachment.push({
          id: serial(live, "file"),
          taskId: live.id,
          name,
          type: "application/octet-stream",
          size: bytes.length,
          content: bytes,
          createdAt: iso(at),
        });
        record(live, at, by, [["ATTACHMENT", null, name]]);
      });

    // Finished cards are archived by the first maintenance run after the board's deadline.
    const retire = (done: Date) => {
      if (repeat || template || !board.archiveDays) return;
      const at = nextMaintenance(+done + board.archiveDays * day);
      if (at > now) return;
      timeline.push({
        at,
        run() {
          enter(live, null);
          live.visit!.leftAt = iso(at);
          live.archivedAt = at;
          record(live, at, null, [["ARCHIVED"]]);
        },
      });
    };
    card.flow.forEach(([on, title, by = worker], index) => {
      const target = column(title);
      const last = end !== null && index === card.flow.length - 1;
      add(on, "move", (at) => move(live, target, at, by), last ? retire : undefined);
    });
    schedule(live, steps);
  }

  function move(live: Live, target: Board["columns"][number], at: Date, actor: string) {
    const before = placement(live);
    const { status, startedAt } = live;
    enter(live, target);
    live.status = columnStatus(target.category);
    if (target.category === "TODO") live.startedAt = null;
    if (target.category === "IN_PROGRESS")
      live.startedAt = status === "OPEN" && startedAt ? startedAt : at;
    live.completedAt = completion(live.status, live.completedAt ?? at);
    visit(live, at, status !== "DONE" && live.status === "DONE");
    record(live, at, actor, [
      ["MOVED", before, placement(live)],
      ...(status === live.status ? [] : [["STATUS_CHANGED", status, live.status] as Event]),
    ]);
  }

  function planIdea(idea: Idea) {
    const live = begin(null, idea);
    const creator = idea.creator!;
    const steps = comments(live);
    steps.push({ on: idea.created, phase: "create", run: (at) => create(live, at, creator) });
    if (idea.project)
      steps.push({
        on: idea.created,
        phase: "describe",
        run: (at) => record(live, at, creator, [["DETAILS"]]),
      });
    if (idea.cancelled !== undefined)
      steps.push({
        on: idea.cancelled,
        phase: "move",
        run(at) {
          live.status = "CANCELLED";
          visit(live, at);
          record(live, at, creator, [["STATUS_CHANGED", "OPEN", "CANCELLED"]]);
        },
      });
    schedule(live, steps);
  }

  for (const board of content.boards) for (const card of board.tasks) planCard(board, card);
  for (const idea of content.backlog) planIdea(idea);
  timeline.sort((a, b) => +a.at - +b.at);
  for (const { at, run } of timeline) run(at);

  const active = new Map<string, number>();
  for (const live of lives) {
    const { card, board } = live;
    const details = "flow" in card ? card : null;
    const { due, planned, repeat } = details ?? {};
    // Archiving empties the column of a live card. The task itself keeps it.
    const title = details && (details.flow.at(-1)?.[1] ?? board!.columns[0].title);
    const column = board && title ? columnId(board, title) : null;
    // Active cards appear in the order of the file.
    const position = column ? (active.get(column) ?? 0) : 0;
    if (column && !live.archivedAt) active.set(column, position + 1);
    rows.Task.push({
      id: live.id,
      title: card.title,
      description: card.description,
      priority: card.priority,
      status: live.status,
      position: live.archivedAt ? null : position,
      columnId: column,
      assigneeId: live.assignee && userId(live.assignee),
      version: live.version,
      dueDate: due === undefined ? null : iso(date(due)),
      completedAt: iso(live.completedAt),
      startedAt: iso(live.startedAt),
      plannedAt: planned === undefined ? null : iso(date(planned)),
      blockedAt: live.block && live.block.start,
      blockReason: live.block && live.block.reason,
      backlogRank: board ? 0 : content.backlog.findIndex((idea) => idea === card) + 1,
      estimate: details?.estimate ?? null,
      fields: json(details?.fields.length ? details.fields : null),
      project: card.project ?? null,
      repeatDays: repeat?.days ?? null,
      repeatAt: repeat ? iso(date(repeat.next)) : null,
      template: details?.template ?? false,
      createdById: card.creator === "Automation" ? null : userId(card.creator ?? board!.owner),
      updatedById: live.updatedBy && userId(live.updatedBy),
      archivedAt: iso(live.archivedAt),
      createdAt: iso(live.createdAt),
      updatedAt: iso(live.updatedAt),
    });
  }
  // KAN numbers are assigned on insert and should follow the creation dates.
  rows.Task.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  return rows;
}
