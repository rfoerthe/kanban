"use client";

import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { ErrorMessage, selectClass } from "@/components/feedback";
import { useMutation } from "@/components/use-mutation";
import { getAssignableUsers } from "@/features/users/queries";
import type { TaskAssignee, TaskWithRelations, TaskStatus, Priority } from "@/lib/types";
import { createBacklogTask, createTask, updateTask } from "../actions";

type Props = { task?: TaskWithRelations; columnId?: string; close: () => void };

export function TaskEditor({ task, columnId, close }: Props) {
  const [original] = useState(task);
  const [users, setUsers] = useState<TaskAssignee[] | null>(null);
  const [lookupFailed, setLookupFailed] = useState(false);
  const [title, setTitle] = useState(original?.title ?? "");
  const [description, setDescription] = useState(original?.description ?? "");
  const [status, setStatus] = useState<TaskStatus>(original?.status ?? "OPEN");
  const [priority, setPriority] = useState<Priority>(original?.priority ?? "MEDIUM");
  const [due, setDue] = useState(original?.dueDate?.toISOString().slice(0, 10) ?? "");
  const [assignee, setAssignee] = useState(original?.assigneeId ?? "");
  const { run, pending, error, setError } = useMutation();
  const placement = columnId ?? original?.columnId;
  const onBoard = Boolean(placement);

  useEffect(() => {
    let current = true;
    getAssignableUsers(placement, original?.adminOnly)
      .then((items) => {
        if (current) setUsers(items);
      })
      .catch(() => {
        if (current) setLookupFailed(true);
      });
    return () => {
      current = false;
    };
  }, [placement, original?.adminOnly]);

  function save() {
    run(async () => {
      const dueDate = due || null;
      const assigneeId = assignee || null;
      if (original) {
        const patch = {
          title,
          description: description.trim() || null,
          priority,
          assigneeId,
          dueDate,
        };
        const saved = await updateTask(
          original.id,
          onBoard ? patch : { ...patch, status },
          original.version
        );
        if (!saved) {
          setError(
            "Someone else changed this task. Copy your edits, then close and reopen to load the latest version."
          );
          return;
        }
      } else if (columnId) {
        await createTask(columnId, title, description, priority, assigneeId, dueDate);
      } else {
        await createBacklogTask(title, description, priority, status, assigneeId, dueDate);
      }
      close();
    });
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{original ? "Edit task" : "Create task"}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="task-title">Title</Label>
            <Input
              id="task-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
              required
              autoFocus
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="task-description">Description</Label>
            <Textarea
              id="task-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              maxLength={20000}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="task-priority">Priority</Label>
              <select
                id="task-priority"
                className={selectClass}
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
              </select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="task-due">Due date</Label>
              <Input
                type="date"
                id="task-due"
                value={due}
                onChange={(e) => setDue(e.target.value)}
                className="h-9"
              />
            </div>
            <div className="grid min-w-0 gap-1.5">
              <Label htmlFor="task-assignee">Assignee</Label>
              <select
                id="task-assignee"
                className={selectClass}
                disabled={!users}
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
              >
                <option value="">
                  {users ? "Unassigned" : lookupFailed ? "Unavailable" : "Loading…"}
                </option>
                {users?.map((u) => (
                  <option value={u.id} key={u.id}>
                    {u.firstName} {u.lastName} (@{u.username})
                  </option>
                ))}
              </select>
            </div>
            {!onBoard && (
              <div className="grid gap-1.5">
                <Label htmlFor="task-status">Status</Label>
                <select
                  id="task-status"
                  className={selectClass}
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TaskStatus)}
                >
                  <option value="OPEN">Open</option>
                  <option value="DONE">Done</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
              </div>
            )}
          </div>
          {lookupFailed && (
            <ErrorMessage>
              Could not load assignees. The current assignment will be kept.
            </ErrorMessage>
          )}
          <ErrorMessage>{error}</ErrorMessage>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit" disabled={!title.trim() || pending}>
              {original ? "Save changes" : "Create task"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
