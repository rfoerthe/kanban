"use client";
import { useTranslator } from "@/features/i18n/locale";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { PageHeader, useCanEdit } from "@/components/workspace";
import type { TaskDetailData } from "../queries";
import { localizedEvent } from "../describe-event";
import { Markdown } from "@/components/markdown";
import { TaskTools, TaskExtras } from "./task-tools";
import { TaskComments } from "./task-comments";
import { TaskLabels } from "./task-labels";
import type { TaskLabel } from "@/lib/types";
import { TaskBoard } from "./task-board";
import { TaskOptions } from "./task-options";
import { dateLabel, PriorityBadge, StatusBadge } from "./task-badges";

export function TaskDetail({
  task,
  labels,
  panel = false,
}: {
  task: TaskDetailData;
  labels: TaskLabel[];
  panel?: boolean;
}) {
  const tr = useTranslator();

  const [showInfo, setShowInfo] = useState(false);
  const board = task.column?.board;
  const canEdit = useCanEdit(board?.id) && !task.archivedAt;
  return (
    <>
      {panel ? (
        <div className="tool-row border-b px-4 py-3 pr-14">
          <Link className="mr-auto text-sm font-medium hover:underline" href={"/tasks/" + task.id}>
            KAN-{task.ticket?.number} ↗
          </Link>
          <TaskOptions task={task} boardId={board?.id} detail />
        </div>
      ) : (
        <PageHeader title={tr("Task details")}>
          <TaskOptions task={task} boardId={board?.id} detail />
        </PageHeader>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-7">
        <div className="mx-auto max-w-5xl space-y-6">
          <Link
            href={
              task.trashedAt
                ? "/tasks?view=trash"
                : task.archivedAt
                  ? "/tasks?view=archive"
                  : "/tasks"
            }
            className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:underline"
          >
            <ArrowLeft className="size-4" />{" "}
            {task.trashedAt ? tr("Trash") : task.archivedAt ? tr("Archive") : tr("All tasks")}
          </Link>
          {task.archivedAt && (
            <p role="status" className="rounded-lg border bg-muted p-3 text-sm">
              {task.trashedAt ? tr("Deleted on") : tr("Archived on")}{" "}
              {dateLabel(task.archivedAt, tr.language)}
              {tr(". Restore to make changes.")}
            </p>
          )}
          {task.adminOnly && (
            <p className="rounded-lg border p-3 text-sm">
              {tr("Visible only to administrators until assigned to another board.")}
            </p>
          )}
          <div className={panel ? "grid gap-5" : "grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]"}>
            <section className="min-w-0 space-y-3">
              <p className="hint font-mono">
                KAN-{task.ticket?.number} {task.project ? "· " + task.project : ""}
              </p>
              {task.blockedAt && (
                <p className="rounded-lg bg-rose-100 p-3 text-sm text-rose-900 dark:bg-rose-950 dark:text-rose-200">
                  {tr("Blocked ·")} {dateLabel(task.blockedAt, tr.language)} · {task.blockReason}
                </p>
              )}
              <h2 className="break-words text-2xl font-semibold tracking-tight">{task.title}</h2>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge task={task} />
                <PriorityBadge priority={task.priority} />
              </div>
              {task.description ? (
                <Markdown text={task.description} />
              ) : (
                <p className="hint">{tr("No description")}</p>
              )}
            </section>

            <Button
              className={cn("justify-start", !panel && "lg:hidden")}
              size="sm"
              variant="outline"
              aria-expanded={showInfo}
              aria-controls="task-properties"
              onClick={() => setShowInfo(!showInfo)}
            >
              {showInfo ? tr("Hide task details") : tr("Show task details")}
              <span className="ml-auto truncate text-xs text-muted-foreground">
                {task.assignee?.username}
                {task.dueDate ? " · " + dateLabel(task.dueDate, tr.language) : ""}
              </span>
            </Button>
            <aside
              id="task-properties"
              className={cn(
                "min-w-0 space-y-4 self-start rounded-xl border bg-muted/25 p-5 text-sm",
                !showInfo && "hidden",
                !panel && "lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:block"
              )}
            >
              <div className="space-y-1.5">
                <h3 className="text-xs font-medium text-muted-foreground">{tr("Board")}</h3>
                <TaskBoard task={task} />
                {board && (
                  <Link
                    className="flex items-center gap-1 break-words text-xs hover:underline"
                    href={"/boards/" + board.id}
                  >
                    {task.column?.title} <ArrowUpRight className="size-3" />
                  </Link>
                )}
              </div>
              <TaskExtras task={task} canEdit={canEdit} />
              <TaskLabels task={task} options={labels} canEdit={canEdit} />
              <dl className="space-y-4 break-words [&_dt]:mb-1 [&_dt]:text-xs [&_dt]:font-medium [&_dt]:text-muted-foreground">
                <div>
                  <dt>{tr("Assignee")}</dt>
                  <dd>
                    {task.assignee
                      ? task.assignee.firstName + " " + task.assignee.lastName
                      : tr("Unassigned")}
                  </dd>
                </div>
                <div>
                  <dt>{tr("Due date")}</dt>
                  <dd>{task.dueDate ? dateLabel(task.dueDate, tr.language) : tr("No due date")}</dd>
                </div>
                <div>
                  <dt>{tr("Created")}</dt>
                  <dd>{dateLabel(task.createdAt, tr.language)}</dd>
                </div>
                {task.startedAt && (
                  <div>
                    <dt>{tr("Started")}</dt>
                    <dd>{dateLabel(task.startedAt, tr.language)}</dd>
                  </div>
                )}
                {task.completedAt && (
                  <div>
                    <dt>{tr("Completed")}</dt>
                    <dd>{dateLabel(task.completedAt, tr.language)}</dd>
                  </div>
                )}
              </dl>
            </aside>
            <div className="min-w-0 space-y-6">
              <TaskTools task={task} canEdit={canEdit} />
              <TaskComments task={task} canEdit={canEdit} />
              <section id="history" className="space-y-3 border-t pt-5">
                <h3 className="font-semibold">{tr("History")}</h3>
                {!task.history.length && (
                  <p className="text-sm text-muted-foreground">{tr("No changes recorded.")}</p>
                )}
                <ol className="divide-y">
                  {task.history.map((entry) => (
                    <li key={entry.id} className="space-y-1 py-3">
                      <p className="break-words text-sm">{localizedEvent(entry, tr)}</p>
                      <p className="break-words text-xs text-muted-foreground">
                        {entry.actorName} ·{" "}
                        <time dateTime={entry.createdAt.toISOString()}>
                          {dateLabel(entry.createdAt, tr.language)} ·{" "}
                          {entry.createdAt.toISOString().slice(11, 16)} UTC
                        </time>
                      </p>
                    </li>
                  ))}
                </ol>
              </section>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
