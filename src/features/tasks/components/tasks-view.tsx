"use client";

import { useState } from "react";
import Link from "next/link";
import Form from "next/form";
import { ChevronLeft, ChevronRight, Plus, Search, Archive, ListChecks } from "lucide-react";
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
  const { boards } = useWorkspace();
  return (
    <Form
      action="/tasks"
      key={taskPageUrl(filters, 1)}
      className="flex flex-wrap items-center gap-2"
    >
      {filters.view === "archive" && <input type="hidden" name="view" value="archive" />}
      <div className="relative min-w-48 flex-1">
        <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
        <Input
          name="q"
          aria-label="Search tasks"
          maxLength={200}
          defaultValue={filters.q}
          placeholder="Search tasks"
          className="h-9 pl-9"
        />
      </div>
      <select
        aria-label="Filter by status"
        name="status"
        defaultValue={filters.status ?? ""}
        className={selectClass}
      >
        <option value="">All statuses</option>
        <option value="OPEN">All open</option>
        <option value="PLANNED">Planned</option>
        <option value="DONE">Done</option>
        <option value="CANCELLED">Cancelled</option>
      </select>
      <select
        aria-label="Filter by priority"
        name="priority"
        defaultValue={filters.priority ?? ""}
        className={selectClass}
      >
        <option value="">All priorities</option>
        <option value="LOW">Low</option>
        <option value="MEDIUM">Medium</option>
        <option value="HIGH">High</option>
      </select>
      <select
        aria-label="Filter by board"
        name="board"
        defaultValue={filters.board}
        className={selectClass + " max-w-44"}
      >
        <option value="">All boards</option>
        <option value="none">No board</option>
        {boards.map((board) => (
          <option value={board.id} key={board.id}>
            {board.title}
          </option>
        ))}
      </select>
      <select
        aria-label="Filter by assignee"
        name="assignee"
        defaultValue={filters.assignee ?? ""}
        className={selectClass}
      >
        <option value="">All assignees</option>
        <option value="me">Assigned to me</option>
        <option value="none">Unassigned</option>
      </select>
      {(labels.length > 0 || filters.label) && (
        <select
          aria-label="Filter by label"
          name="label"
          defaultValue={filters.label}
          className={selectClass + " max-w-44"}
        >
          <option value="">All labels</option>
          {labels.map((label) => (
            <option value={label.id} key={label.id}>
              {label.name}
              {label.scope === "admins"
                ? " · Admins"
                : label.scope === "team"
                  ? ""
                  : " · " +
                    (boards.find((board) => "board:" + board.id === label.scope)?.title ??
                      "Restricted")}
            </option>
          ))}
        </select>
      )}
      <Button type="submit" variant="outline" size="lg">
        Apply
      </Button>
      <Link
        href={filters.view === "archive" ? "/tasks?view=archive" : "/tasks"}
        className={buttonVariants({ variant: "ghost" })}
      >
        Reset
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
  const { user } = useWorkspace();
  const [creating, setCreating] = useState(false);
  const { total, page, pages, tasks } = result;
  const archive = filters.view === "archive";

  return (
    <>
      <PageHeader title={archive ? "Archive" : "Tasks"}>
        <Link
          href={archive ? "/tasks" : "/tasks?view=archive"}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          {archive ? (
            <>
              <ListChecks />
              Active tasks
            </>
          ) : (
            <>
              <Archive />
              Archive
            </>
          )}
        </Link>
        {!archive && user.role !== "VIEWER" && (
          <Button onClick={() => setCreating(true)}>
            <Plus />
            New task
          </Button>
        )}
      </PageHeader>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
        <TaskFilters filters={filters} labels={labels} />
        {tasks.length ? (
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full min-w-[790px] text-left text-sm">
              <thead className="border-b bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  {["Task", "Status", "Priority", "Assignee", "Due date", "Board", ""].map(
                    (heading) => (
                      <th scope="col" key={heading} className="px-3 py-3 font-medium">
                        {heading || <span className="sr-only">Actions</span>}
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody className="divide-y">
                {tasks.map((task) => (
                  <tr key={task.id} className="hover:bg-muted/30">
                    <td className="max-w-80 min-w-40 px-3 py-3">
                      <Link
                        href={"/tasks/" + task.id}
                        prefetch={false}
                        className="break-words font-medium hover:underline"
                      >
                        {task.title}
                      </Link>
                      {task.adminOnly && (
                        <span className="ml-1 text-xs text-muted-foreground">Admins only</span>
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
                      <PriorityBadge priority={task.priority} />
                    </td>
                    <td className="max-w-44 break-words px-3">
                      {task.assignee ? task.assignee.firstName + " " + task.assignee.lastName : "—"}
                    </td>
                    <td className="whitespace-nowrap px-3 text-xs">
                      {task.dueDate ? dateLabel(task.dueDate) : "—"}
                    </td>
                    <td className="w-48 px-3">
                      <TaskBoard task={task} />
                    </td>
                    <td className="w-12 px-2">
                      <TaskOptions task={task} boardId={task.column?.board.id} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed py-16 text-center text-sm text-muted-foreground">
            No tasks match this view.
          </div>
        )}
        <nav aria-label="Task pages" className="flex flex-wrap items-center gap-3 text-sm">
          <span className="mr-auto text-muted-foreground">
            {total} {total === 1 ? "task" : "tasks"}
          </span>
          {page > 1 && (
            <Link
              className={buttonVariants({ variant: "outline", size: "sm" })}
              href={taskPageUrl(filters, page - 1)}
            >
              <ChevronLeft />
              Previous
            </Link>
          )}
          <span>
            Page {page} of {pages}
          </span>
          {page < pages && (
            <Link
              className={buttonVariants({ variant: "outline", size: "sm" })}
              href={taskPageUrl(filters, page + 1)}
            >
              Next
              <ChevronRight />
            </Link>
          )}
        </nav>
      </div>
      {creating && <TaskEditor close={() => setCreating(false)} />}
    </>
  );
}
