"use client";

import Link from "next/link";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { PageHeader, useCanEdit } from "@/components/workspace";
import type { TaskDetailData } from "../queries";
import { describeEvent } from "../describe-event";
import { TaskComments } from "./task-comments";
import { TaskLabels } from "./task-labels";
import type { TaskLabel } from "@/lib/types";
import { TaskBoard } from "./task-board";
import { TaskOptions } from "./task-options";
import { dateLabel, PriorityBadge, StatusBadge } from "./task-badges";

export function TaskDetail({ task, labels }: { task: TaskDetailData; labels: TaskLabel[] }) {
  const board = task.column?.board;
  const canEdit = useCanEdit(board?.id) && !task.archivedAt;
  return (
    <>
      <PageHeader title="Task details">
        <TaskOptions task={task} boardId={board?.id} detail />
      </PageHeader>
      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-7">
        <div className="mx-auto max-w-5xl space-y-6">
          <Link
            href={task.archivedAt ? "/tasks?view=archive" : "/tasks"}
            className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:underline"
          >
            <ArrowLeft className="size-4" /> {task.archivedAt ? "Archive" : "All tasks"}
          </Link>
          {task.archivedAt && (
            <p role="status" className="rounded-lg border bg-muted p-3 text-sm">
              Archived on {dateLabel(task.archivedAt)}. Restore to make changes.
            </p>
          )}
          {task.adminOnly && (
            <p className="rounded-lg border p-3 text-sm">
              Visible only to administrators until assigned to another board.
            </p>
          )}
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
            <div className="min-w-0 space-y-6">
              <section className="space-y-4">
                <h2 className="break-words text-2xl font-semibold tracking-tight">{task.title}</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge task={task} />
                  <PriorityBadge priority={task.priority} />
                </div>
                <p className="whitespace-pre-wrap break-words text-sm leading-6">
                  {task.description || "No description"}
                </p>
              </section>
              <TaskComments task={task} canEdit={canEdit} />
              <section id="history" className="space-y-3 border-t pt-5">
                <h3 className="font-semibold">History</h3>
                {!task.history.length && (
                  <p className="text-sm text-muted-foreground">No changes recorded.</p>
                )}
                <ol className="divide-y">
                  {task.history.map((entry) => (
                    <li key={entry.id} className="space-y-1 py-3">
                      <p className="break-words text-sm">{describeEvent(entry)}</p>
                      <p className="break-words text-xs text-muted-foreground">
                        {entry.actorName} ·{" "}
                        <time dateTime={entry.createdAt.toISOString()}>
                          {dateLabel(entry.createdAt)} ·{" "}
                          {entry.createdAt.toISOString().slice(11, 16)} UTC
                        </time>
                      </p>
                    </li>
                  ))}
                </ol>
              </section>
            </div>
            <aside className="min-w-0 space-y-4 self-start rounded-xl border bg-muted/25 p-5 text-sm max-lg:row-start-1">
              <div className="space-y-1.5">
                <h3 className="text-xs font-medium text-muted-foreground">Board</h3>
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
              <TaskLabels task={task} options={labels} canEdit={canEdit} />
              <dl className="space-y-4 break-words [&_dt]:mb-1 [&_dt]:text-xs [&_dt]:font-medium [&_dt]:text-muted-foreground">
                <div>
                  <dt>Assignee</dt>
                  <dd>
                    {task.assignee
                      ? task.assignee.firstName + " " + task.assignee.lastName
                      : "Unassigned"}
                  </dd>
                </div>
                <div>
                  <dt>Due date</dt>
                  <dd>{task.dueDate ? dateLabel(task.dueDate) : "No due date"}</dd>
                </div>
                <div>
                  <dt>Created</dt>
                  <dd>{dateLabel(task.createdAt)}</dd>
                </div>
                {task.completedAt && (
                  <div>
                    <dt>Completed</dt>
                    <dd>{dateLabel(task.completedAt)}</dd>
                  </div>
                )}
              </dl>
            </aside>
          </div>
        </div>
      </div>
    </>
  );
}
