"use client";
import { useTranslator } from "@/features/i18n/locale";

import { useState, useEffect, useOptimistic } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  X,
  Eye,
  EyeOff,
  Plus,
  Clock3,
  ListChecks,
  Paperclip,
  Link2,
  Settings2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ActionForm, field, nullable, optionalNumber } from "@/components/action-form";
import { ErrorMessage, selectClass } from "@/components/feedback";
import { useWorkspace } from "@/components/workspace";
import { useMutation } from "@/components/use-mutation";
import { getAssignableUsers } from "@/features/users/queries";
import type { TaskDetailData } from "../queries";
import {
  updateTool,
  watchTask,
  uploadAttachment,
  relationChoices,
  addSubtask,
} from "../tool-actions";
import { customFields, type TaskTool } from "../tools-schema";
import { dateLabel } from "./task-badges";

type Props = { task: TaskDetailData; canEdit: boolean };
function date(d: Date | null) {
  return d?.toISOString().slice(0, 10) ?? "";
}
function useTool(task: TaskDetailData) {
  const { run, error, pending } = useMutation();
  const save = (tool: TaskTool) => updateTool(task.id, task.version, tool);
  const change = (tool: TaskTool) =>
    run(async () => {
      await save(tool);
    });
  return { save, change, error, pending, run };
}

function PlanningFields({ task }: { task: TaskDetailData }) {
  const tr = useTranslator();

  const initial = customFields.parse(task.fields ?? []);
  const [rows, setRows] = useState(initial);
  return (
    <ActionForm
      className="space-y-3"
      success={tr("Details saved")}
      save={(data) =>
        updateTool(task.id, task.version, {
          type: "details",
          data: {
            project: nullable(data, "project"),
            estimate: optionalNumber(data, "estimate"),
            plannedAt: nullable(data, "plannedAt"),
            repeatDays: optionalNumber(data, "repeatDays"),
            repeatAt: nullable(data, "repeatAt"),
            fields: rows.filter((r) => r.name.trim()),
            template: data.has("template"),
          },
        })
      }
      failure={tr(
        "Set both a recurrence interval and a date, or leave both empty. Check for changes."
      )}
    >
      <label className="field">
        {tr("Project")}
        <Input name="project" defaultValue={task.project ?? ""} maxLength={80} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="field">
          {tr("Planned start")}
          <Input
            name="plannedAt"
            max={date(task.dueDate) || undefined}
            type="date"
            defaultValue={date(task.plannedAt)}
          />
        </label>
        <label className="field">
          {tr("Estimate (min)")}
          <Input
            name="estimate"
            type="number"
            defaultValue={task.estimate ?? ""}
            min={1}
            max={1000000}
          />
        </label>
        <label className="field">
          {tr("Repeat every (days)")}
          <Input
            name="repeatDays"
            type="number"
            min={1}
            max={3650}
            defaultValue={task.repeatDays ?? ""}
          />
        </label>
        <label className="field">
          {tr("Next occurrence")}
          <Input type="date" name="repeatAt" defaultValue={date(task.repeatAt)} />
        </label>
      </div>
      <label className="check">
        <input name="template" type="checkbox" defaultChecked={task.template} />
        {tr("Use as a task template")}
      </label>
      {rows.map((row, i) => (
        <div className="flex items-center gap-2" key={i}>
          <Input
            placeholder={tr("Field name")}
            aria-label={tr("Field name")}
            required
            maxLength={64}
            value={row.name}
            onChange={(e) =>
              setRows(rows.map((r, j) => (i === j ? { ...r, name: e.target.value } : r)))
            }
          />
          <Input
            placeholder={tr("Value")}
            aria-label={tr("Value")}
            maxLength={500}
            value={row.value}
            onChange={(e) =>
              setRows(rows.map((r, j) => (i === j ? { ...r, value: e.target.value } : r)))
            }
          />
          <Button
            type="button"
            aria-label={tr("Remove field")}
            size="icon-sm"
            variant="ghost"
            onClick={() => setRows(rows.filter((_, j) => j !== i))}
          >
            <X />
          </Button>
        </div>
      ))}
      <div className="flex justify-between">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={rows.length >= 30}
          onClick={() => setRows([...rows, { name: "", value: "" }])}
        >
          <Plus />
          {tr("Custom field")}
        </Button>
        <Button type="submit" size="sm">
          {tr("Save details")}
        </Button>
      </div>
    </ActionForm>
  );
}

function Relations({ task, canEdit }: Props) {
  const tr = useTranslator();

  const [choices, setChoices] = useState<Awaited<ReturnType<typeof relationChoices>> | null>(null);
  const { change, save, error, pending } = useTool(task);
  const links = [
    ...task.links.map((link) => ({ item: link.target, kind: link.kind, parent: true })),
    ...task.inbound.map((link) => ({ item: link.task, kind: link.kind, parent: false })),
  ];
  return (
    <details className="space-y-3 rounded-lg border p-3" open={links.length > 0}>
      <summary>
        <Link2 className="mr-2 inline size-4" />
        {tr("Subtasks and dependencies ·")} {links.length}
      </summary>
      {links.map(({ item, kind, parent }) => (
        <div key={item.id + kind + parent} className="tool-row text-sm">
          <span className="hint">
            {kind === "PARENT"
              ? parent
                ? tr("Parent")
                : tr("Subtask")
              : parent
                ? tr("Depends on")
                : tr("Required by")}
          </span>
          <Link className="min-w-0 flex-1 break-words hover:underline" href={"/tasks/" + item.id}>
            KAN-{item.ticket?.number} · {item.title}
          </Link>
          {item.status === "DONE" && "✓"}
          {item.archivedAt && <span className="hint">{tr("Archived")}</span>}
          {parent && canEdit && (
            <Button
              aria-label={tr("Unlink")}
              disabled={pending}
              size="icon-xs"
              variant="ghost"
              onClick={() =>
                change({
                  type: "link",
                  kind: kind === "PARENT" ? "PARENT" : "DEPENDS",
                  targetId: item.id,
                  remove: true,
                })
              }
            >
              <X />
            </Button>
          )}
        </div>
      ))}
      <ErrorMessage>{error}</ErrorMessage>
      {canEdit && (
        <>
          <ActionForm
            reset
            failure={tr("Check the destination, capacity and transition rules.")}
            className="tool-row"
            save={(d) => addSubtask(task.id, task.version, field(d, "title"))}
          >
            <Input
              className="min-w-32 flex-1"
              name="title"
              placeholder={tr("Subtask title")}
              aria-label={tr("Subtask title")}
              required
              maxLength={200}
            />
            <Button type="submit" size="sm" variant="outline">
              <Plus />
              {tr("Create subtask")}
            </Button>
          </ActionForm>
          <ActionForm
            className="tool-row"
            save={async (d) => setChoices(await relationChoices(task.id, field(d, "q")))}
          >
            <Input
              placeholder={tr("Title or KAN number")}
              name="q"
              maxLength={200}
              className="min-w-32 flex-1"
              aria-label={tr("Find related tasks")}
            />
            <Button type="submit" variant="outline" size="sm">
              {tr("Find tasks")}
            </Button>
          </ActionForm>
          {choices?.length === 0 && <p className="hint">{tr("No matching tasks.")}</p>}
          {choices && choices.length > 0 && (
            <ActionForm
              className="tool-row"
              failure={tr("Check for cycles, duplicate links and existing parents.")}
              save={async (d) => {
                await save({
                  type: "link",
                  targetId: field(d, "target"),
                  kind: field(d, "kind") === "PARENT" ? "PARENT" : "DEPENDS",
                  remove: false,
                });
                setChoices(null);
              }}
            >
              <select className={selectClass} name="kind" aria-label={tr("Relation")}>
                <option value="PARENT">{tr("Parent")}</option>
                <option value="DEPENDS">{tr("Depends on")}</option>
              </select>
              <select
                name="target"
                aria-label={tr("Related task")}
                className={selectClass + " max-w-full flex-1"}
              >
                {choices.map((c) => (
                  <option key={c.id} value={c.id}>
                    KAN-{c.ticket?.number} · {c.title}
                  </option>
                ))}
              </select>
              <Button type="submit" size="sm">
                {tr("Link")}
              </Button>
            </ActionForm>
          )}
        </>
      )}
    </details>
  );
}

export function TaskTools({ task, canEdit }: Props) {
  const tr = useTranslator();

  const { user, now } = useWorkspace();
  const { change, save, error, pending, run } = useTool(task);
  const [checklist, toggle] = useOptimistic(
    task.checklist,
    (list, item: { id: string; done: boolean }) =>
      list.map((i) => (i.id === item.id ? { ...i, done: item.done } : i))
  );
  const done = checklist.filter((item) => item.done).length;
  const spent = task.workLogs.reduce((sum, item) => sum + item.minutes, 0);
  const fields = customFields.parse(task.fields ?? []);
  return (
    <section className="space-y-3">
      {(fields.length > 0 || task.plannedAt || task.repeatAt || task.template) && (
        <div className="tool-row text-sm">
          {fields.map((f, i) => (
            <span className="rounded bg-muted px-2 py-1 [overflow-wrap:anywhere]" key={i}>
              {f.name} · {f.value}
            </span>
          ))}
          {task.plannedAt && (
            <span>
              {tr("Planned ·")} {dateLabel(task.plannedAt, tr.language)}
            </span>
          )}
          {task.repeatAt && (
            <span>
              {tr("Next ·")} {dateLabel(task.repeatAt, tr.language)}
            </span>
          )}
          {task.template && <span>{tr("Template")}</span>}
        </div>
      )}
      {canEdit && (
        <details className="space-y-3 rounded-lg border p-3">
          <summary>
            <Settings2 className="mr-2 inline size-4" />
            {tr("Planning, recurrence and custom fields")}
          </summary>
          <PlanningFields task={task} key={task.version} />
        </details>
      )}
      <ErrorMessage>{error}</ErrorMessage>
      <details className="space-y-3 rounded-lg border p-3" open>
        <summary>
          <ListChecks className="mr-2 inline size-4" />
          {tr("Checklist ·")} {done}/{task.checklist.length}
        </summary>
        {!!task.checklist.length && (
          <progress
            className="block h-1.5 w-full accent-primary"
            value={done}
            max={task.checklist.length}
          />
        )}
        {checklist.map((item) => (
          <div className="flex items-center justify-between gap-2" key={item.id}>
            <label className="check min-w-0">
              <input
                type="checkbox"
                disabled={!canEdit || pending}
                checked={item.done}
                onChange={(e) => {
                  const state = { id: item.id, done: e.target.checked };
                  run(async () => {
                    toggle(state);
                    await save({ type: "check", ...state });
                  });
                }}
              />
              <span
                className={item.done ? "break-all text-muted-foreground line-through" : "break-all"}
              >
                {item.title}
              </span>
            </label>
            {canEdit && (
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={tr("Remove checklist item")}
                onClick={() => change({ type: "check-remove", id: item.id })}
              >
                <X />
              </Button>
            )}
          </div>
        ))}
        {canEdit && (
          <ActionForm
            reset
            className="flex items-start gap-2"
            save={(d) => save({ type: "check-add", title: field(d, "title") })}
          >
            <Input
              required
              maxLength={200}
              name="title"
              placeholder={tr("New checklist item")}
              aria-label={tr("New checklist item")}
            />
            <Button type="submit" variant="outline" aria-label={tr("Add checklist item")}>
              <Plus />
            </Button>
          </ActionForm>
        )}
      </details>
      <Relations task={task} canEdit={canEdit} />
      <details className="space-y-3 rounded-lg border p-3" open={task.attachments.length > 0}>
        <summary>
          <Paperclip className="mr-2 inline size-4" />
          {tr("Attachments ·")} {task.attachments.length}
        </summary>
        {task.attachments.map((f) => (
          <div key={f.id} className="tool-row">
            <a
              className="min-w-0 flex-1 break-all text-sm hover:underline"
              href={"/api/files/" + f.id}
              download
            >
              {f.type.startsWith("image/") && (
                <Image
                  unoptimized
                  src={"/api/files/" + f.id + "?preview"}
                  alt={f.name}
                  width={280}
                  height={180}
                  className="mb-1 max-h-40 w-auto rounded object-contain"
                />
              )}
              {f.name} · {Math.ceil(f.size / 1024)} KB
            </a>
            {canEdit && (
              <Button
                aria-label={tr("Remove attachment")}
                variant="ghost"
                size="icon-xs"
                onClick={() => change({ type: "file-remove", id: f.id })}
              >
                <X />
              </Button>
            )}
          </div>
        ))}
        {canEdit && (
          <ActionForm
            reset
            className="tool-row"
            failure={tr("Upload failed. Each file must be at most 2 MB.")}
            save={async (d) => {
              const f = d.get("file");
              if (!(f instanceof File) || f.size > 2097152) throw new Error();
              await uploadAttachment(task.id, task.version, f);
            }}
          >
            <Input
              type="file"
              name="file"
              className="min-w-32 flex-1"
              aria-label={tr("Choose file")}
              required
            />
            <Button type="submit" size="sm">
              {tr("Upload")}
            </Button>
            <span className="hint">≤ 2 MB</span>
          </ActionForm>
        )}
      </details>
      <details className="space-y-3 rounded-lg border p-3">
        <summary>
          <Clock3 className="mr-2 inline size-4" />
          {tr("Time log ·")} {spent}
          {task.estimate ? " / " + task.estimate : ""} min
        </summary>
        {task.workLogs.map((log) => (
          <div key={log.id} className="tool-row text-sm">
            <span className="hint">
              {log.user?.username} · {dateLabel(log.createdAt, tr.language)}
            </span>
            {log.minutes} min <span className="break-all">{log.note}</span>
            {canEdit && (log.userId === user.id || user.role === "ADMIN") && (
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={tr("Remove time entry")}
                onClick={() => change({ type: "time-remove", id: log.id })}
              >
                <X />
              </Button>
            )}
          </div>
        ))}
        {canEdit && (
          <ActionForm
            reset
            className="tool-row"
            save={(d) =>
              save({ type: "time", minutes: Number(d.get("minutes")), note: field(d, "note") })
            }
          >
            <Input
              type="number"
              className="w-24"
              min={1}
              max={1440}
              required
              placeholder={tr("Minutes")}
              name="minutes"
              aria-label={tr("Minutes")}
            />
            <Input
              className="min-w-28 flex-1"
              name="note"
              maxLength={500}
              placeholder={tr("Note")}
              aria-label={tr("Note")}
            />
            <Button size="sm" type="submit">
              {tr("Log time")}
            </Button>
          </ActionForm>
        )}
        <h4 className="panel-title">{tr("Time in stage")}</h4>
        {task.stages.map((s) => (
          <p key={s.id} className="hint">
            {s.title} ·{" "}
            {Math.max(0, ((s.leftAt?.getTime() ?? now) - s.enteredAt.getTime()) / 3600000).toFixed(
              1
            )}{" "}
            h {s.waiting ? " · " + tr("Waiting") : ""}
          </p>
        ))}
      </details>
    </section>
  );
}

export function TaskExtras({ task, canEdit }: Props) {
  const tr = useTranslator();

  const { user } = useWorkspace();
  const { run, save, change, pending, error } = useTool(task);
  const watched = task.people.some((p) => p.kind === "WATCH" && p.user.id === user.id);
  const [choices, setChoices] = useState<Awaited<ReturnType<typeof getAssignableUsers>>>([]);
  const { columnId, adminOnly } = task;
  useEffect(() => {
    let live = true;
    if (canEdit)
      getAssignableUsers(columnId, adminOnly)
        .then((rows) => {
          if (live) setChoices(rows);
        })
        .catch(() => {
          if (live) setChoices([]);
        });
    return () => {
      live = false;
    };
  }, [canEdit, adminOnly, columnId]);
  const participants = task.people.filter((p) => p.kind === "ASSIGNEE");
  return (
    <section className="space-y-2">
      {!task.archivedAt && (
        <Button
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={() => run(() => watchTask(task.id, !watched))}
        >
          {watched ? <EyeOff /> : <Eye />}
          {watched ? tr("Stop watching") : tr("Watch task")}
        </Button>
      )}
      <ErrorMessage>{error}</ErrorMessage>
      <h3 className="hint">{tr("Additional assignees")}</h3>
      {participants.map(({ user: u }) => (
        <div className="tool-row" key={u.id}>
          @{u.username}
          {canEdit && (
            <Button
              aria-label={tr("Remove assignee")}
              size="icon-xs"
              variant="ghost"
              onClick={() => change({ type: "assign", userId: u.id, remove: true })}
            >
              <X />
            </Button>
          )}
        </div>
      ))}
      {canEdit && (
        <ActionForm
          reset
          className="flex gap-1"
          save={(d) => save({ type: "assign", userId: field(d, "userId"), remove: false })}
        >
          <select
            className={selectClass + " w-full"}
            name="userId"
            required
            aria-label={tr("Additional assignee")}
            defaultValue=""
          >
            <option value="">{tr("Select person")}</option>
            {choices
              .filter(
                (c) => c.id !== task.assigneeId && !participants.some((p) => p.user.id === c.id)
              )
              .map((c) => (
                <option key={c.id} value={c.id}>
                  @{c.username}
                </option>
              ))}
          </select>
          <Button size="icon" aria-label={tr("Add assignee")} type="submit" variant="outline">
            <Plus />
          </Button>
        </ActionForm>
      )}
    </section>
  );
}
