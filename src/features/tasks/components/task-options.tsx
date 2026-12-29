"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  MoreHorizontal,
  History,
  Pencil,
  Trash2,
  UserPlus,
  Archive,
  ArchiveRestore,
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
import { deleteTask, updateTask, archiveTask, restoreTask } from "../actions";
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
  const { user } = useWorkspace();
  const router = useRouter();
  const { run, pending, error, setError } = useMutation(
    "Unable to change this task. Please retry."
  );
  const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);
  const close = () => setDialog(null);
  const canEdit = useCanEdit(boardId);
  if (!canEdit) return null;
  if (task.archivedAt)
    return (
      <>
        <Button
          size="sm"
          variant="outline"
          aria-label={"Restore " + task.title}
          disabled={pending}
          onClick={() =>
            run(async () => {
              await restoreTask(task.id, task.version);
            })
          }
        >
          <ArchiveRestore />
          Restore
        </Button>
        <ErrorMessage>{error}</ErrorMessage>
      </>
    );
  return (
    <>
      {detail && (
        <Button variant="outline" onClick={() => setDialog("edit")}>
          <Pencil />
          Edit
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              disabled={pending}
              variant="ghost"
              size="icon-sm"
              aria-label={"Actions for " + task.title}
            />
          }
        >
          <MoreHorizontal />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {!detail && (
            <DropdownMenuItem onClick={() => setDialog("edit")}>
              <Pencil />
              Edit task
            </DropdownMenuItem>
          )}
          {!detail && (
            <DropdownMenuItem
              render={<Link prefetch={false} href={"/tasks/" + task.id + "#history"} />}
            >
              <History />
              History
            </DropdownMenuItem>
          )}
          {user.id !== task.assigneeId && (
            <DropdownMenuItem
              onClick={() =>
                run(async () => {
                  const saved = await updateTask(task.id, { assigneeId: user.id }, task.version);
                  if (!saved) setError("Task changed. Please try again.");
                })
              }
            >
              <UserPlus />
              Assign to me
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
            Archive task
          </DropdownMenuItem>
          <DropdownMenuItem className="text-destructive" onClick={() => setDialog("delete")}>
            <Trash2 />
            Delete task
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {dialog === "edit" && <TaskEditor task={task} close={close} />}
      {dialog === "delete" && (
        <Confirm
          close={close}
          title="Delete task?"
          action={async () => {
            await deleteTask(task.id, task.version);
            if (detail) router.replace("/tasks");
          }}
        >
          “{task.title}” and its comments and history will be permanently deleted. You can archive
          the task instead to keep them.
        </Confirm>
      )}
      <ErrorMessage>{error}</ErrorMessage>
    </>
  );
}
