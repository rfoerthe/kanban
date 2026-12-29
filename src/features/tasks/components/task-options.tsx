"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MoreHorizontal, History, Pencil, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/confirm";
import { useWorkspace } from "@/components/workspace";
import { ErrorMessage } from "@/components/feedback";
import { useMutation } from "@/components/use-mutation";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { TaskWithRelations } from "@/lib/types";
import { deleteTask, updateTask } from "../actions";
import { TaskEditor } from "./task-editor";

export function TaskOptions({
  task,
  detail = false,
}: {
  task: TaskWithRelations;
  detail?: boolean;
}) {
  const { user } = useWorkspace();
  const router = useRouter();
  const { run, pending, error } = useMutation("Could not assign this task. Please retry.");
  const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);
  const close = () => setDialog(null);
  if (user.role === "VIEWER") return null;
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
                  await updateTask(task.id, { assigneeId: user.id }, task.version);
                })
              }
            >
              <UserPlus />
              Assign to me
            </DropdownMenuItem>
          )}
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
          “{task.title}” and its history will be permanently deleted.
        </Confirm>
      )}
      <ErrorMessage>{error}</ErrorMessage>
    </>
  );
}
