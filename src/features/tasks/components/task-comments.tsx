"use client";

import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ErrorMessage } from "@/components/feedback";
import { Confirm } from "@/components/confirm";
import { useMutation } from "@/components/use-mutation";
import { useWorkspace } from "@/components/workspace";
import type { TaskDetailData } from "../queries";
import { addComment, deleteComment, updateComment } from "../collaboration-actions";
import { dateLabel } from "./task-badges";

type Comment = TaskDetailData["comments"][number];

function CommentForm({
  taskId,
  comment,
  close,
}: {
  taskId: string;
  comment?: Comment;
  close?: () => void;
}) {
  const [original] = useState(comment);
  const [body, setBody] = useState(original?.body ?? "");
  const { pending, run, error } = useMutation(
    "Unable to post this comment. Check for changes and try again."
  );
  function save() {
    run(async () => {
      if (original) await updateComment(taskId, original.id, original.version, body);
      else await addComment(taskId, body);
      setBody("");
      close?.();
    });
  }
  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <Textarea
        aria-label={original ? "Edit comment" : "New comment"}
        placeholder="Write a comment…"
        maxLength={5000}
        required
        value={body}
        onChange={(event) => setBody(event.target.value)}
        disabled={pending}
      />
      <ErrorMessage>{error}</ErrorMessage>
      <div className="flex justify-end gap-2">
        {close && (
          <Button type="button" variant="outline" size="sm" onClick={close}>
            Cancel
          </Button>
        )}
        <Button type="submit" size="sm" disabled={pending || !body.trim()}>
          {original ? "Save comment" : "Post comment"}
        </Button>
      </div>
    </form>
  );
}

function CommentItem({ comment, canEdit }: { comment: Comment; canEdit: boolean }) {
  const { user } = useWorkspace();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const own = user.id === comment.authorId;
  return (
    <li className="space-y-2 rounded-lg border p-3">
      <div className="flex items-center gap-2">
        <span className="break-words text-sm font-medium">{comment.authorName}</span>
        <time
          dateTime={comment.createdAt.toISOString()}
          className="mr-auto text-xs text-muted-foreground"
        >
          {dateLabel(comment.createdAt)}
          {comment.version > 1 && " · edited"}
        </time>
        {canEdit && own && (
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label="Edit comment"
            onClick={() => setEditing(true)}
          >
            <Pencil />
          </Button>
        )}
        {canEdit && (own || user.role === "ADMIN") && (
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label="Delete comment"
            onClick={() => setDeleting(true)}
          >
            <Trash2 />
          </Button>
        )}
      </div>
      {editing && canEdit ? (
        <CommentForm taskId={comment.taskId} comment={comment} close={() => setEditing(false)} />
      ) : (
        <p className="whitespace-pre-wrap break-words text-sm leading-6">{comment.body}</p>
      )}
      {deleting && (
        <Confirm
          title="Delete comment?"
          close={() => setDeleting(false)}
          action={() => deleteComment(comment.taskId, comment.id, comment.version)}
        >
          The comment will be permanently removed.
        </Confirm>
      )}
    </li>
  );
}

export function TaskComments({ task, canEdit }: { task: TaskDetailData; canEdit: boolean }) {
  return (
    <section aria-label="Comments" className="space-y-3 border-t pt-5">
      <h3 className="font-semibold">
        Comments{" "}
        <span className="text-sm font-normal text-muted-foreground">{task.comments.length}</span>
      </h3>
      {task.comments.length > 0 && (
        <ol className="space-y-3">
          {task.comments.map((comment) => (
            <CommentItem key={comment.id} comment={comment} canEdit={canEdit} />
          ))}
        </ol>
      )}
      {canEdit && <CommentForm taskId={task.id} />}
      {!task.comments.length && !canEdit && (
        <p className="text-sm text-muted-foreground">No comments yet.</p>
      )}
    </section>
  );
}
