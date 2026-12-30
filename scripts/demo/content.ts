import { readdir, readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { parse } from "yaml";
import { z } from "zod";
import { ruleSchema } from "../../src/features/automation/schemas";
import { columnSchema, flowSchema, groupSchema } from "../../src/features/boards/schemas";
import { viewSchema } from "../../src/features/boards/views";
import { commentSchema, labelSchema, taskSchema } from "../../src/features/tasks/schemas";
import { customFields, detailsSchema } from "../../src/features/tasks/tools-schema";
import { createUserSchema } from "../../src/features/users/schemas";
import { titleSchema } from "../../src/lib/validation";

// Offsets count working days from the day of loading. Negative values lie in the past.
const offset = z.int().min(-300).max(300);
const past = offset.max(0);
const slug = z
  .string()
  .max(64)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
const person = z.string().regex(/^[a-z]+(\.[a-z]+)+$/, "Use a lowercase username like anna.berg");

const teamsSchema = z.array(
  z.strictObject({
    id: slug,
    title: titleSchema,
    people: z
      .array(
        createUserSchema
          .pick({ firstName: true, lastName: true })
          .extend({ username: person, job: titleSchema })
      )
      .min(1),
  })
);

const base = z.strictObject({
  id: slug,
  title: taskSchema.shape.title,
  description: taskSchema.shape.description.unwrap().min(1),
  project: detailsSchema.shape.project.unwrap().min(1).optional(),
  priority: taskSchema.shape.priority.default("MEDIUM"),
  creator: person.optional(),
  created: past,
  comments: z.array(z.strictObject({ by: person, on: past, text: commentSchema })).default([]),
});

const cardSchema = base.extend({
  // Copies of recurring cards come from the maintenance job.
  creator: person.or(z.literal("Automation")).optional(),
  assignee: person.optional(),
  people: z.array(person).default([]),
  watchers: z.array(person).default([]),
  labels: z.array(z.string()).default([]),
  planned: offset.optional(),
  due: offset.optional(),
  estimate: detailsSchema.shape.estimate.unwrap().optional(),
  fields: z
    .record(z.string(), z.string())
    .transform((fields) => Object.entries(fields).map(([name, value]) => ({ name, value })))
    .pipe(customFields)
    .default([]),
  checklist: z.array(titleSchema).default([]),
  checked: z.int().min(0).optional(),
  flow: z.array(z.tuple([past, titleSchema]).or(z.tuple([past, titleSchema, person]))).default([]),
  blocked: z
    .array(
      z.strictObject({
        from: past,
        to: past.optional(),
        reason: z.string().trim().min(1).max(500),
      })
    )
    .default([]),
  time: z
    .array(
      z.strictObject({
        by: person.optional(),
        on: past,
        minutes: z.int().min(1).max(1440),
        note: z.string().trim().max(500),
      })
    )
    .default([]),
  attachments: z
    .array(
      z.strictObject({
        name: z.string().regex(/^[^\p{Cc}/\\]{1,200}$/u),
        by: person.optional(),
        on: past,
        content: z.string().min(1),
      })
    )
    .default([]),
  parent: slug.optional(),
  depends: z.array(slug).default([]),
  repeat: z
    .strictObject({ days: detailsSchema.shape.repeatDays.unwrap(), next: offset.min(1) })
    .optional(),
  template: z.boolean().default(false),
});

const ideaSchema = base.extend({ cancelled: past.optional() });

const boardSchema = flowSchema
  .omit({ wipGroups: true })
  .partial()
  .extend({
    title: titleSchema,
    owner: person,
    managers: z.array(person).default([]),
    teams: z.record(slug, z.enum(["VIEWER", "EDITOR"])),
    favorites: z.array(slug).default([]),
    columns: z.array(columnSchema.extend({ allowedFrom: z.array(titleSchema).optional() })).min(2),
    groups: z.array(groupSchema.extend({ columns: z.array(titleSchema).min(1) })).default([]),
    labels: z.record(labelSchema.shape.name, labelSchema.shape.color),
    rules: z
      .array(
        z.strictObject({
          ...ruleSchema.shape,
          columnId: z.never().optional(),
          column: titleSchema.optional(),
          priority: ruleSchema.shape.priority.optional(),
        })
      )
      .default([]),
    views: z
      .array(
        z.strictObject({
          title: titleSchema,
          by: person,
          shared: z.boolean().default(true),
          filters: viewSchema.partial(),
        })
      )
      .default([]),
    tasks: z.array(cardSchema),
  });

export type Card = z.output<typeof cardSchema>;
export type Idea = z.output<typeof ideaSchema>;
export type Board = z.output<typeof boardSchema> & { id: string };
export interface Content {
  teams: z.output<typeof teamsSchema>;
  boards: Board[];
  backlog: Idea[];
}

export const people = (content: Content) => content.teams.flatMap((team) => team.people);
export const managers = (board: Board) => [...new Set([board.owner, ...board.managers])];

// Everyone with access to a board, or only those who may edit it.
export function members({ teams }: Content, board: Board, editing = false) {
  const granted = teams.filter(({ id }) =>
    editing ? board.teams[id] === "EDITOR" : id in board.teams
  );
  return new Set([
    ...managers(board),
    ...granted.flatMap((team) => team.people.map(({ username }) => username)),
  ]);
}

// The same pattern that turns a comment into a notification.
export function mentions(text: string) {
  return Array.from(text.matchAll(/(?:^|\s)@([\p{L}\p{N}_.-]{1,128})/gu), (match) =>
    match[1].replace(/\.$/, "")
  );
}
export const reference = /\{\{kan:([a-z0-9-]+)\/([a-z0-9-]+)\}\}/g;

export async function readContent(directory = join(process.cwd(), "prisma/demo")) {
  async function read<T extends z.ZodType>(file: string, schema: T): Promise<z.output<T>> {
    const raw = parse(await readFile(join(directory, file), "utf8"));
    const result = schema.safeParse(raw);
    if (result.success) return result.data;
    // Name the card in the message. Its place in the list would not help anyone.
    const issues = result.error.issues.map(({ path: [list, index, ...rest], message }) => {
      const card = list === "tasks" && raw.tasks?.[index]?.id;
      return [file, ...(card ? [card, ...rest] : [list, index, ...rest])]
        .filter((part) => part !== undefined)
        .join(" › ")
        .concat(": ", message);
    });
    throw new Error(issues.join("\n"));
  }
  const files = (await readdir(join(directory, "boards")))
    .filter((f) => f.endsWith(".yaml"))
    .sort();
  const content: Content = {
    teams: await read("teams.yaml", teamsSchema),
    boards: await Promise.all(
      files.map(async (file) => ({
        id: basename(file, ".yaml"),
        ...(await read(join("boards", file), boardSchema)),
      }))
    ),
    backlog: await read("backlog.yaml", z.array(ideaSchema)),
  };
  const found = problems(content);
  if (found.length) throw new Error(found.join("\n"));
  return content;
}

const duplicates = (values: string[]) => values.filter((v, i) => values.indexOf(v) !== i);

// Rules the application enforces while people work. The loader writes past them, so check here.
export function problems(content: Content) {
  const found: string[] = [];
  const expect = (valid: unknown, where: string, message: string) => {
    if (!valid) found.push(where + ": " + message);
  };
  const everyone = new Set(people(content).map(({ username }) => username));
  const teams = new Set(content.teams.map(({ id }) => id));
  const cards = new Set([
    ...content.boards.flatMap((b) => b.tasks.map(({ id }) => b.id + "/" + id)),
    ...content.backlog.map(({ id }) => "backlog/" + id),
  ]);

  for (const [name, values] of [
    ["usernames", people(content).map(({ username }) => username)],
    ["teams", content.teams.flatMap((t) => [t.id])],
    ["team titles", content.teams.map((t) => t.title)],
    ["board titles", content.boards.map((b) => b.title)],
    ["backlog ids", content.backlog.map((t) => t.id)],
  ] as const)
    expect(!duplicates(values).length, name, "duplicate " + duplicates(values).join(", "));

  function texts(where: string, card: Card | Idea, readers: Set<string>) {
    for (const text of [card.description, ...card.comments.map((c) => c.text)])
      for (const [, board, id] of text.matchAll(reference))
        expect(cards.has(`${board}/${id}`), where, `unknown reference ${board}/${id}`);
    for (const comment of card.comments) {
      expect(comment.on >= card.created, where, "comment precedes the card");
      for (const name of mentions(comment.text))
        expect(readers.has(name), where, `@${name} cannot see this card`);
    }
  }

  for (const idea of content.backlog) {
    const where = "backlog › " + idea.id;
    for (const name of [idea.creator, ...idea.comments.map((c) => c.by)])
      expect(name && everyone.has(name), where, `unknown person ${name}`);
    expect((idea.cancelled ?? 0) >= idea.created, where, "cancelled before it was created");
    texts(where, idea, everyone);
  }

  for (const board of content.boards) {
    const columns = new Map(board.columns.map((column) => [column.title, column]));
    const editors = members(content, board, true);
    const readers = members(content, board);
    const byId = new Map(board.tasks.map((card) => [card.id, card]));
    const at = board.id;
    expect(columns.size === board.columns.length, at, "duplicate column title");
    expect(
      byId.size === board.tasks.length,
      at,
      "duplicate card " + duplicates(board.tasks.map((t) => t.id))
    );
    expect(board.columns[0].category === "TODO", at, "the first column must be a TODO column");
    for (const id of [...Object.keys(board.teams), ...board.favorites])
      expect(teams.has(id), at, `unknown team ${id}`);
    for (const name of managers(board)) expect(everyone.has(name), at, `unknown person ${name}`);
    for (const title of [
      ...board.columns.flatMap((c) => c.allowedFrom ?? []),
      ...board.groups.flatMap((g) => g.columns),
      ...board.rules.flatMap((r) => r.column ?? []),
    ])
      expect(columns.has(title), at, `unknown column ${title}`);
    for (const view of board.views) {
      expect(
        view.shared ? editors.has(view.by) : readers.has(view.by),
        at,
        `${view.by} cannot save this view`
      );
      expect(
        !view.filters.label || view.filters.label in board.labels,
        at,
        "unknown label in a view"
      );
    }

    // A prerequisite is a subtask or a dependency. It has to be finished first.
    const needs = new Map<string, string[]>(
      board.tasks.map((card) => [
        card.id,
        [...card.depends, ...board.tasks.filter((c) => c.parent === card.id).map((c) => c.id)],
      ])
    );
    const reaches = (from: string, to: string, seen = new Set<string>()): boolean =>
      (needs.get(from) ?? []).some(
        (next) => next === to || (!seen.has(next) && reaches(next, to, seen.add(next)))
      );

    for (const card of board.tasks) {
      const where = `${board.id} › ${card.id}`;
      const done = finished(board, card);
      for (const name of [
        card.creator === "Automation" ? undefined : card.creator,
        card.assignee,
        ...card.people,
        ...card.flow.map((step) => step[2]),
        ...card.comments.map((c) => c.by),
        ...card.time.map((t) => t.by),
        ...card.attachments.map((a) => a.by),
      ])
        expect(!name || editors.has(name), where, `${name} cannot edit this board`);
      for (const name of card.watchers)
        expect(readers.has(name), where, `${name} cannot see this board`);
      expect(!card.assignee || !card.people.includes(card.assignee), where, "assigned twice");
      for (const label of card.labels)
        expect(label in board.labels, where, `unknown label ${label}`);

      let previous = { on: card.created, title: board.columns[0].title };
      for (const [on, title] of card.flow) {
        const column = columns.get(title);
        expect(column, where, `unknown column ${title}`);
        expect(on >= previous.on, where, `${title} precedes ${previous.title}`);
        expect(title !== previous.title, where, `stays in ${title}`);
        expect(
          !column?.allowedFrom?.length || column.allowedFrom.includes(previous.title),
          where,
          `cannot move from ${previous.title} to ${title}`
        );
        previous = { on, title };
      }
      for (const { on } of [...card.time, ...card.attachments])
        expect(on >= card.created, where, "entry precedes the card");

      let free = card.created;
      for (const [index, block] of card.blocked.entries()) {
        expect(block.from >= free, where, "blocks overlap or precede the card");
        expect(
          block.to === undefined ? index === card.blocked.length - 1 : block.to >= block.from,
          where,
          "invalid block"
        );
        free = block.to ?? 0;
        expect(
          done === null || (block.to !== undefined && block.to <= done),
          where,
          "blocked after it was finished"
        );
      }

      const checked = card.checked ?? (done === null ? 0 : card.checklist.length);
      expect(checked <= card.checklist.length, where, "more checks than items");
      expect(
        done === null || checked === card.checklist.length,
        where,
        "finished with an open checklist"
      );
      expect(
        card.planned === undefined || card.due === undefined || card.planned <= card.due,
        where,
        "planned start follows the due date"
      );

      for (const id of [...card.depends, ...(card.parent ? [card.parent] : [])])
        expect(byId.has(id) && id !== card.id, where, `unknown card ${id} on this board`);
      expect(!reaches(card.id, card.id), where, "circular dependency");
      for (const id of needs.get(card.id) ?? []) {
        const other = byId.get(id);
        const earlier = other && finished(board, other);
        expect(
          done === null || (typeof earlier === "number" && earlier <= done),
          where,
          `finished before ${id}`
        );
      }
      texts(where, card, readers);
    }

    const count = (titles: string[]) =>
      board.tasks.filter((card) => titles.includes(card.flow.at(-1)?.[1] ?? board.columns[0].title))
        .length;
    for (const c of board.columns)
      expect(
        !c.hardLimit || !c.wipLimit || count([c.title]) <= c.wipLimit,
        at,
        `${c.title} exceeds its limit`
      );
    for (const g of board.groups)
      expect(!g.hard || count(g.columns) <= g.limit, at, `${g.title} exceeds its limit`);
    const active = board.columns.filter((c) => c.category === "IN_PROGRESS").map((c) => c.title);
    expect(
      !board.hardLimit || !board.wipLimit || count(active) <= board.wipLimit,
      at,
      "the board exceeds its limit"
    );
  }
  return found;
}

// The offset of the last move, if it ended in a DONE column.
export function finished(board: Board, card: Card) {
  const last = card.flow.at(-1);
  if (!last) return null;
  return board.columns.find((c) => c.title === last[1])?.category === "DONE" ? last[0] : null;
}
