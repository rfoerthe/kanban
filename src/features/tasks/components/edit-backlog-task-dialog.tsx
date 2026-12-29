"use client";

import { useState, useEffect } from "react";
import { useBacklogStore } from "@/features/tasks/store";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import { Loader2 } from "lucide-react";
import type { BacklogTask, Priority, TaskStatus, TaskAssignee } from "@/lib/types";
import { getAssignableUsers } from "@/features/users/queries";

interface EditBacklogTaskDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task: BacklogTask;
}

export function EditBacklogTaskDialog(props: EditBacklogTaskDialogProps) {
  return props.open ? <Editor key={props.task.id} {...props} /> : null;
}

function Editor({
  open,
  onOpenChange,
  task,
}: EditBacklogTaskDialogProps) {
  const { updateTask } = useBacklogStore();
  const [version] = useState(task.version);
  const [failed, setFailed] = useState(false);
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description ?? "");
  const [priority, setPriority] = useState<Priority>(task.priority as Priority);
  const [status, setStatus] = useState<TaskStatus>(task.status as TaskStatus);
  const [assigneeId, setAssigneeId] = useState<string | null>(task.assigneeId ?? null);
  const [users, setUsers] = useState<TaskAssignee[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const onBoard = task.columnId !== null;

  useEffect(() => {
    getAssignableUsers().then(setUsers);
  }, []);

  const assigneeLabel = (() => {
    if (!assigneeId) return "Unassigned";
    const u = users.find((u) => u.id === assigneeId);
    if (u) return `${u.firstName} ${u.lastName}`;
    if (task.assignee && task.assigneeId === assigneeId)
      return `${task.assignee.firstName} ${task.assignee.lastName}`;
    return "Loading…";
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    setIsSubmitting(true);
    try {
      await updateTask(task.id, {
        title: title.trim(),
        description: description.trim() || null,
        priority,
        ...(!onBoard && { status }),
        assigneeId,
      }, version);
      onOpenChange(false);
    } catch {
      setFailed(true);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>Edit Task</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <div className="space-y-4 py-4">
            <div>
              <Label htmlFor="edit-backlog-title">Title</Label>
              <Input
                id="edit-backlog-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1.5"
                autoFocus
              />
            </div>

            <div>
              <Label htmlFor="edit-backlog-description">Description</Label>
              <Textarea
                id="edit-backlog-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Add details…"
                className="mt-1.5"
                rows={3}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="edit-backlog-priority">Priority</Label>
                <Select
                  value={priority}
                  onValueChange={(v) => setPriority(v as Priority)}
                >
                  <SelectTrigger className="mt-1.5">
                    <span className="flex flex-1 text-left">{{ LOW: "Low", MEDIUM: "Medium", HIGH: "High" }[priority]}</span>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="LOW">Low</SelectItem>
                    <SelectItem value="MEDIUM">Medium</SelectItem>
                    <SelectItem value="HIGH">High</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="edit-backlog-status">Status</Label>
                <Select
                  value={status}
                  onValueChange={(v) => setStatus(v as TaskStatus)}
                  disabled={onBoard}
                >
                  <SelectTrigger className="mt-1.5">
                    <span className="flex flex-1 text-left">{{ OPEN: "Open", DONE: "Done", CANCELLED: "Cancelled" }[status]}</span>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="OPEN">Open</SelectItem>
                    <SelectItem value="DONE">Done</SelectItem>
                    <SelectItem value="CANCELLED">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label htmlFor="edit-backlog-assignee">Assignee</Label>
              <Select
                value={assigneeId ?? "unassigned"}
                onValueChange={(v) => setAssigneeId(v === "unassigned" ? null : v)}
              >
                <SelectTrigger className="mt-1.5">
                  <span className="flex flex-1 text-left">{assigneeLabel}</span>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unassigned">Unassigned</SelectItem>
                  {users.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.firstName} {u.lastName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {failed && <p role="alert" className="mb-2 text-sm text-destructive">Could not save this task. Reload to check for changes.</p>}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!title.trim() || isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving…
                </>
              ) : (
                "Save Changes"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
