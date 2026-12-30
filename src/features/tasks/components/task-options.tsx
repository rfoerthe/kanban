"use client";
import { useTranslator } from "@/features/i18n/locale";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  MoreHorizontal,
  ArrowRightLeft,
  History,
  Pencil,
  Trash2,
  UserPlus,
  Archive,
  ArchiveRestore,
  Copy,
  Ban,
  CircleCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/confirm";
import { useWorkspace, useCanEdit } from "@/components/workspace";
import { ErrorMessage } from "@/components/feedback";
import { useMutation } from "@/components/use-mutation";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { TaskWithRelations } from "@/lib/types";
import { trashTask, updateTask, archiveTask, restoreTask } from "../actions";
import { emptyTrashItem, updateTool, copyTask } from "../tool-actions";
import { ActionForm, field } from "@/components/action-form";
import { Input } from "@/components/ui/input";
import { Dialog, DialogTitle, DialogContent } from "@/components/ui/dialog";
import { CopyTarget, MoveDialog } from "./move-dialog";
import { TaskEditor } from "./task-editor";

export function TaskOptions({
  task,
  boardId,
  detail = false,
}: {
  task: TaskWithRelations;
  boardId?: string;
  detail?: boolean;
}) {
  const tr = useTranslator();

  const { user } = useWorkspace();
  const router = useRouter();
  const { run, pending, error, setError } = useMutation(
    tr("Unable to change this task. Please retry.")
  );
  const [dialog, setDialog] = useState<"edit" | "delete" | "copy" | "block" | "move" | null>(null);
  const close = () => setDialog(null);
  const canEdit = useCanEdit(boardId);
  if (!canEdit) return null;
  if (task.archivedAt)
    return (
      <>
        <Button
          size="sm"
          variant="outline"
          aria-label={tr("Restore") + " " + task.title}
          disabled={pending}
          onClick={() =>
            run(async () => {
              await restoreTask(task.id, task.version);
            })
          }
        >
          <ArchiveRestore />
          {tr("Restore")}
        </Button>
        {task.trashedAt && user.role === "ADMIN" && (
          <Button
            size="icon-sm"
            variant="destructive"
            aria-label={tr("Delete permanently")}
            onClick={() => setDialog("delete")}
          >
            <Trash2 />
          </Button>
        )}
        {dialog === "delete" && (
          <Confirm
            close={close}
            title={tr("Delete permanently?")}
            action={async () => {
              await emptyTrashItem(task.id, task.version);
              if (detail) router.replace("/tasks?view=trash");
            }}
          >
            {tr("This permanently removes the task and its history.")}
          </Confirm>
        )}
        <ErrorMessage>{error}</ErrorMessage>
      </>
    );
  return (
    <>
      {detail && (
        <Button variant="outline" onClick={() => setDialog("edit")}>
          <Pencil />
          <span className="max-sm:sr-only">{tr("Edit")}</span>
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              disabled={pending}
              variant="ghost"
              size="icon-sm"
              aria-label={tr("Actions for") + " " + task.title}
            />
          }
        >
          <MoreHorizontal />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {!detail && (
            <DropdownMenuItem onClick={() => setDialog("edit")}>
              <Pencil />
              {tr("Edit task")}
            </DropdownMenuItem>
          )}
          {!detail && (
            <DropdownMenuItem
              render={<Link prefetch={false} href={"/tasks/" + task.id + "#history"} />}
            >
              <History />
              {tr("History")}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={() => setDialog("move")}>
            <ArrowRightLeft />
            {tr("Move to column")}
          </DropdownMenuItem>
          {task.status === "OPEN" && (
            <DropdownMenuItem
              onClick={() =>
                task.blockedAt
                  ? run(async () => {
                      await updateTool(task.id, task.version, { type: "block", reason: null });
                    })
                  : setDialog("block")
              }
            >
              {task.blockedAt ? <CircleCheck /> : <Ban />}
              {task.blockedAt ? tr("Resolve block") : tr("Block task")}
            </DropdownMenuItem>
          )}
          {task.status === "OPEN" && !task.columnId && (
            <DropdownMenuItem
              onClick={() =>
                run(async () => {
                  await updateTool(task.id, task.version, {
                    type: "start",
                    active: !task.startedAt,
                  });
                })
              }
            >
              {task.startedAt ? tr("Stop work") : tr("Start work")}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={() => setDialog("copy")}>
            <Copy />
            {tr("Duplicate task")}
          </DropdownMenuItem>
          {user.id !== task.assigneeId && (
            <DropdownMenuItem
              onClick={() =>
                run(async () => {
                  const saved = await updateTask(task.id, { assigneeId: user.id }, task.version);
                  if (!saved) setError(tr("Task changed. Please try again."));
                })
              }
            >
              <UserPlus />
              {tr("Assign to me")}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            onClick={() =>
              run(async () => {
                await archiveTask(task.id, task.version);
              })
            }
          >
            <Archive />
            {tr("Archive task")}
          </DropdownMenuItem>
          <DropdownMenuItem className="text-destructive" onClick={() => setDialog("delete")}>
            <Trash2 />
            {tr("Delete task")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {(dialog === "block" || dialog === "copy") && (
        <Dialog
          open
          onOpenChange={(v) => {
            if (!v) close();
          }}
        >
          <DialogContent>
            <DialogTitle>
              {dialog === "block" ? tr("Block task") : tr("Duplicate task")}
            </DialogTitle>
            <ActionForm
              save={async (d) => {
                if (dialog === "block")
                  await updateTool(task.id, task.version, {
                    type: "block",
                    reason: field(d, "value"),
                  });
                else {
                  const id = await copyTask(
                    task.id,
                    task.version,
                    field(d, "value"),
                    boardId ? field(d, "targetColumn") : undefined
                  );
                  router.push("/tasks/" + id);
                }
                close();
              }}
            >
              <label className="field">
                {dialog === "block" ? tr("Reason") : tr("Title")}
                <Input
                  required
                  autoFocus
                  name="value"
                  maxLength={dialog === "block" ? 500 : 200}
                  defaultValue={dialog === "block" ? "" : task.title}
                />
              </label>
              {dialog === "copy" && boardId && (
                <CopyTarget board={boardId} current={task.columnId} />
              )}
              <Button type="submit">{dialog === "block" ? tr("Block") : tr("Duplicate")}</Button>
            </ActionForm>
          </DialogContent>
        </Dialog>
      )}
      {dialog === "move" && <MoveDialog task={task} boardId={boardId} close={close} />}
      {dialog === "edit" && <TaskEditor task={task} close={close} />}
      {dialog === "delete" && (
        <Confirm
          close={close}
          title={tr("Delete task?")}
          action={async () => {
            await trashTask(task.id, task.version);
            if (detail) router.replace("/tasks");
          }}
        >
          “{task.title}
          {tr("” will move to the trash. You can restore it later.")}
        </Confirm>
      )}
      <ErrorMessage>{error}</ErrorMessage>
    </>
  );
}
