"use client";
import { useTranslator } from "@/features/i18n/locale";

import { useState } from "react";
import Link from "next/link";
import Form from "next/form";
import {
  ArrowUp,
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
  Archive,
  ListChecks,
} from "lucide-react";
import { useMutation } from "@/components/use-mutation";
import { updateTool, bulkEdit } from "../tool-actions";
import { updateTask } from "../actions";
import { ErrorMessage } from "@/components/feedback";
import type { Priority, BacklogTask } from "@/lib/types";
import { PageHeader, useWorkspace } from "@/components/workspace";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { selectClass } from "@/components/feedback";
import type { TaskPage } from "../queries";
import { taskPageUrl, type Filters } from "../filters";
import { LabelList } from "./task-labels";
import type { TaskLabel } from "@/lib/types";
import { TaskEditor } from "./task-editor";
import { TaskBoard } from "./task-board";
import { TaskOptions } from "./task-options";
import { PriorityBadge, StatusBadge, dateLabel } from "./task-badges";

function TaskFilters({ filters, labels }: { filters: Filters; labels: TaskLabel[] }) {
  const tr = useTranslator();

  const { boards } = useWorkspace();
  const [open, setOpen] = useState(false);
  const active = [
    filters.board,
    filters.status,
    filters.priority,
    filters.assignee,
    filters.label,
    filters.sort,
  ].filter(Boolean).length;
  return (
    <Form
      action="/tasks"
      key={taskPageUrl(filters, 1)}
      className="flex flex-wrap items-center gap-2"
    >
      {filters.view && <input type="hidden" name="view" value={filters.view} />}
      <div className="relative min-w-48 flex-1 max-md:basis-full">
        <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
        <Input
          name="q"
          aria-label={tr("Search tasks")}
          maxLength={200}
          defaultValue={filters.q}
          placeholder={tr("Search tasks")}
          className="h-9 pl-9"
        />
      </div>
      <Button
        className="md:hidden"
        type="button"
        aria-expanded={open}
        variant="outline"
        onClick={() => setOpen(!open)}
      >
        {tr("Filters")} {active || ""}
      </Button>
      <div className={(open ? "contents" : "hidden") + " md:contents"}>
        <select
          aria-label={tr("Filter by status")}
          name="status"
          defaultValue={filters.status ?? ""}
          className={selectClass}
        >
          <option value="">{tr("All statuses")}</option>
          <option value="OPEN">{tr("All open")}</option>
          <option value="READY">{tr("Planned")}</option>
          <option value="IN_PROGRESS">{tr("In progress")}</option>
          <option value="BLOCKED">{tr("Blocked")}</option>
          <option value="LATE">{tr("Overdue")}</option>
          <option value="TODAY">{tr("Due today")}</option>
          <option value="PLANNED">{tr("All open on boards")}</option>
          <option value="DONE">{tr("Done")}</option>
          <option value="CANCELLED">{tr("Cancelled")}</option>
        </select>
        <select
          aria-label={tr("Filter by priority")}
          name="priority"
          defaultValue={filters.priority ?? ""}
          className={selectClass}
        >
          <option value="">{tr("All priorities")}</option>
          <option value="LOW">{tr("Low")}</option>
          <option value="MEDIUM">{tr("Medium")}</option>
          <option value="HIGH">{tr("High")}</option>
        </select>
        <select
          aria-label={tr("Filter by board")}
          name="board"
          defaultValue={filters.board}
          className={selectClass + " max-w-44"}
        >
          <option value="">{tr("All boards")}</option>
          <option value="none">{tr("No board")}</option>
          {boards.map((board) => (
            <option value={board.id} key={board.id}>
              {board.title}
            </option>
          ))}
        </select>
        <select
          aria-label={tr("Filter by assignee")}
          name="assignee"
          defaultValue={filters.assignee ?? ""}
          className={selectClass}
        >
          <option value="">{tr("All assignees")}</option>
          <option value="me">{tr("Assigned to me")}</option>
          <option value="none">{tr("Unassigned")}</option>
        </select>
        {(labels.length > 0 || filters.label) && (
          <select
            aria-label={tr("Filter by label")}
            name="label"
            defaultValue={filters.label}
            className={selectClass + " max-w-44"}
          >
            <option value="">{tr("All labels")}</option>
            {labels.map((label) => (
              <option value={label.id} key={label.id}>
                {label.name}
                {label.scope === "admins"
                  ? " · Admins"
                  : label.scope === "team"
                    ? ""
                    : " · " +
                      (boards.find((board) => "board:" + board.id === label.scope)?.title ??
                        tr("Restricted"))}
              </option>
            ))}
          </select>
        )}
        {filters.view !== "backlog" && (
          <select
            aria-label={tr("Sort by")}
            name="sort"
            className={selectClass}
            defaultValue={filters.sort ?? ""}
          >
            <option value="">{tr("Newest")}</option>
            <option value="oldest">{tr("Oldest")}</option>
            <option value="title">{tr("Title")}</option>
            <option value="assignee">{tr("Assignee")}</option>
            <option value="priority">{tr("Priority")}</option>
            <option value="due">{tr("Due date")}</option>
            <option value="updated">{tr("Last update")}</option>
          </select>
        )}
      </div>
      <Button type="submit" variant="outline" size="lg">
        {tr("Apply")}
      </Button>
      <Link
        href={filters.view ? "/tasks?view=" + filters.view : "/tasks"}
        className={buttonVariants({ variant: "ghost" })}
      >
        {tr("Reset")}
      </Link>
    </Form>
  );
}

export function TasksView({
  result,
  filters,
  labels,
}: {
  result: TaskPage;
  filters: Filters;
  labels: TaskLabel[];
}) {
  const tr = useTranslator();

  const { user, boards } = useWorkspace();
  const canEdit = (task: BacklogTask) =>
    !task.archivedAt &&
    user.role !== "VIEWER" &&
    (!task.column || boards.some((b) => b.id === task.column?.board.id && b.canEdit));
  const [selected, setSelected] = useState<{ id: string; version: number }[]>([]);
  const { error, run, pending } = useMutation(
    tr("Unable to apply changes. Check for newer versions.")
  );
  const [editing, setEditing] = useState<string | null>(null);
  const backlog = filters.view === "backlog";
  const trash = filters.view === "trash";
  const [creating, setCreating] = useState(false);
  const { total, page, pages, tasks } = result;
  const archive = filters.view === "archive" || trash;
  // Keep the version seen when a card was selected, even if a live refresh arrives.
  const checked = selected.filter((item) =>
    tasks.some((task) => task.id === item.id && canEdit(task))
  );

  return (
    <>
      <PageHeader
        title={
          trash
            ? tr("Trash")
            : backlog
              ? tr("Backlog")
              : filters.view === "templates"
                ? tr("Task templates")
                : archive
                  ? tr("Archive")
                  : tr("Tasks")
        }
      >
        <Link
          href={archive ? "/tasks" : "/tasks?view=archive"}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          {archive ? (
            <>
              <ListChecks />
              <span className="max-sm:sr-only">{tr("Active tasks")}</span>
            </>
          ) : (
            <>
              <Archive />
              <span className="max-sm:sr-only">{tr("Archive")}</span>
            </>
          )}
        </Link>
        {!archive && user.role !== "VIEWER" && (
          <Button onClick={() => setCreating(true)}>
            <Plus />
            <span className="max-sm:sr-only">{tr("New task")}</span>
          </Button>
        )}
      </PageHeader>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
        <div className="grid grid-cols-2 items-center gap-1 sm:flex sm:flex-wrap">
          <Link
            className={buttonVariants({
              size: "sm",
              variant: !filters.view ? "secondary" : "ghost",
            })}
            href="/tasks"
          >
            {tr("All tasks")}
          </Link>
          <Link
            className={buttonVariants({ size: "sm", variant: backlog ? "secondary" : "ghost" })}
            href="/tasks?view=backlog"
          >
            {tr("Backlog")}
          </Link>
          <Link
            className={buttonVariants({
              size: "sm",
              variant: filters.view === "templates" ? "secondary" : "ghost",
            })}
            href="/tasks?view=templates"
          >
            {tr("Task templates")}
          </Link>
          <Link
            className={buttonVariants({ size: "sm", variant: trash ? "secondary" : "ghost" })}
            href="/tasks?view=trash"
          >
            {tr("Trash")}
          </Link>
        </div>
        <TaskFilters filters={filters} labels={labels} />
        {backlog && (
          <p className="hint">
            {tr("Order unplaced work with the arrows. Choose a board to start planning.")}
          </p>
        )}
        {filters.view === "templates" && (
          <p className="hint">
            {tr("Duplicate a template from its menu. Each new copy gets an unchecked checklist.")}
          </p>
        )}
        <ErrorMessage>{error}</ErrorMessage>
        {checked.length > 0 && (
          <div className="tool-row">
            <b className="text-sm">
              {checked.length} {tr("selected")}
            </b>
            <Button
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() =>
                run(async () => {
                  await bulkEdit(checked, { type: "mine" });
                  setSelected([]);
                })
              }
            >
              {tr("Assign to me")}
            </Button>
            <select
              className={selectClass}
              aria-label={tr("Set priority")}
              value=""
              onChange={(e) => {
                const priority = e.target.value as Priority;
                run(async () => {
                  await bulkEdit(checked, { type: "priority", priority });
                  setSelected([]);
                });
              }}
            >
              <option value="" disabled>
                {tr("Set priority")}
              </option>
              <option value="HIGH">{tr("High")}</option>
              <option value="MEDIUM">{tr("Medium")}</option>
              <option value="LOW">{tr("Low")}</option>
            </select>
            <Button
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() =>
                run(async () => {
                  await bulkEdit(checked, { type: "archive" });
                  setSelected([]);
                })
              }
            >
              {tr("Archive selected")}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected([])}>
              {tr("Clear")}
            </Button>
          </div>
        )}
        {tasks.length ? (
          <div className="overflow-x-auto rounded-xl border">
            <table className="task-grid w-full text-left text-sm md:min-w-[790px]">
              <thead className="border-b bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="px-3">
                    {!archive && user.role !== "VIEWER" && (
                      <input
                        type="checkbox"
                        aria-label={tr("Select page")}
                        checked={
                          checked.length > 0 && checked.length === tasks.filter(canEdit).length
                        }
                        onChange={(e) =>
                          setSelected(
                            e.target.checked
                              ? tasks.filter(canEdit).map(({ id, version }) => ({ id, version }))
                              : []
                          )
                        }
                      />
                    )}
                  </th>
                  {[
                    tr("Task"),
                    tr("Status"),
                    tr("Priority"),
                    tr("Assignee"),
                    tr("Due date"),
                    tr("Board"),
                    "",
                  ].map((heading) => (
                    <th scope="col" key={heading} className="px-3 py-3 font-medium">
                      {heading || <span className="sr-only">{tr("Actions")}</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {tasks.map((task) => (
                  <tr key={task.id} className="hover:bg-muted/30">
                    <td className="w-10 px-3" data-cell="select">
                      {canEdit(task) && (
                        <input
                          type="checkbox"
                          aria-label={tr("Select") + " " + task.title}
                          checked={selected.some((item) => item.id === task.id)}
                          onChange={(e) =>
                            setSelected(
                              e.target.checked
                                ? [...selected, { id: task.id, version: task.version }]
                                : selected.filter((item) => item.id !== task.id)
                            )
                          }
                        />
                      )}
                      {backlog && canEdit(task) && (
                        <div className="flex">
                          {(["up", "down"] as const).map((direction) => (
                            <Button
                              variant="ghost"
                              key={direction}
                              size="icon-xs"
                              aria-label={
                                tr(direction === "up" ? "Move up" : "Move down") + " " + task.title
                              }
                              onClick={() =>
                                run(async () => {
                                  await updateTool(task.id, task.version, {
                                    type: "backlog",
                                    direction,
                                  });
                                })
                              }
                            >
                              {direction === "up" ? <ArrowUp /> : <ArrowDown />}
                            </Button>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="max-w-80 min-w-40 px-3 py-3" data-cell="title">
                      <div className="hint font-mono">
                        KAN-{task.ticket?.number}{" "}
                        {task.blockedAt && (
                          <span className="text-destructive">{tr("Blocked")}</span>
                        )}
                      </div>
                      <Link
                        href={"/tasks/" + task.id}
                        prefetch={false}
                        className="break-words font-medium hover:underline"
                      >
                        {task.title}
                      </Link>
                      {task.adminOnly && (
                        <span className="ml-1 text-xs text-muted-foreground">
                          {tr("Admins only")}
                        </span>
                      )}
                      <LabelList task={task} />
                      {task.description && (
                        <p className="mt-1 truncate text-xs text-muted-foreground">
                          {task.description}
                        </p>
                      )}
                    </td>
                    <td className="px-3">
                      <StatusBadge task={task} />
                    </td>
                    <td className="px-3">
                      {!canEdit(task) ? (
                        <PriorityBadge priority={task.priority} />
                      ) : editing === task.id ? (
                        <select
                          autoFocus
                          aria-label={tr("Change priority")}
                          className={selectClass}
                          value={task.priority}
                          onBlur={() => setEditing(null)}
                          onChange={(e) => {
                            const priority = e.target.value as Priority;
                            setEditing(null);
                            run(async () => {
                              if (!(await updateTask(task.id, { priority }, task.version)))
                                throw new Error();
                            });
                          }}
                        >
                          <option value="HIGH">{tr("High")}</option>
                          <option value="MEDIUM">{tr("Medium")}</option>
                          <option value="LOW">{tr("Low")}</option>
                        </select>
                      ) : (
                        <button
                          aria-label={tr("Edit priority") + " " + task.title}
                          onClick={() => setEditing(task.id)}
                        >
                          <PriorityBadge priority={task.priority} />
                        </button>
                      )}
                    </td>
                    <td className="max-w-44 break-words px-3">
                      {task.assignee ? task.assignee.firstName + " " + task.assignee.lastName : "—"}
                      {task.people.map((p) => (
                        <div key={p.user.id} className="hint">
                          @{p.user.username}
                        </div>
                      ))}
                    </td>
                    <td className="whitespace-nowrap px-3 text-xs">
                      {task.dueDate ? dateLabel(task.dueDate, tr.language) : "—"}
                    </td>
                    <td className="w-48 px-3" data-cell="board">
                      <TaskBoard task={task} />
                    </td>
                    <td className="w-12 px-2" data-cell={archive ? "restore" : "actions"}>
                      <TaskOptions task={task} boardId={task.column?.board.id} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed py-16 text-center text-sm text-muted-foreground">
            {tr("No tasks match this view.")}
          </div>
        )}
        <nav aria-label={tr("Task pages")} className="flex flex-wrap items-center gap-3 text-sm">
          <span className="mr-auto text-muted-foreground">
            {total} {total === 1 ? tr("task") : tr("tasks")}
          </span>
          {page > 1 && (
            <Link
              className={buttonVariants({ variant: "outline", size: "sm" })}
              href={taskPageUrl(filters, page - 1)}
            >
              <ChevronLeft />
              {tr("Previous")}
            </Link>
          )}
          <span>
            {tr("Page")} {page} {tr("of")} {pages}
          </span>
          {page < pages && (
            <Link
              className={buttonVariants({ variant: "outline", size: "sm" })}
              href={taskPageUrl(filters, page + 1)}
            >
              {tr("Next")}
              <ChevronRight />
            </Link>
          )}
        </nav>
      </div>
      {creating && <TaskEditor close={() => setCreating(false)} />}
    </>
  );
}
