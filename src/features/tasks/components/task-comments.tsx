"use client";
import { useTranslator } from "@/features/i18n/locale";

import { useState, useRef, useEffect } from "react";
import { mentionOptions } from "../tool-actions";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MarkdownEditor, Markdown } from "@/components/markdown";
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
  const tr = useTranslator();

  const input = useRef<HTMLTextAreaElement>(null);
  const [original] = useState(comment);
  const [body, setBody] = useState(original?.body ?? "");
  const { pending, run, error } = useMutation(
    tr("Unable to post this comment. Check for changes and try again.")
  );
  const prefix = body.match(/(?:^|\s)@([\p{L}\p{N}_.-]{0,128})$/u)?.[1];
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
      <MarkdownEditor
        ref={input}
        mentions
        aria-label={original ? tr("Edit comment") : tr("New comment")}
        placeholder={tr("Write a comment…")}
        maxLength={5000}
        required
        value={body}
        onChange={setBody}
        disabled={pending}
      />
      {prefix !== undefined && (
        <Mentions
          key={prefix}
          prefix={prefix}
          taskId={taskId}
          insert={(name) => {
            const handle =
              /^[\p{L}\p{N}_-][\p{L}\p{N}_.-]*$/u.test(name) && !name.endsWith(".")
                ? name
                : "[" + name + "]";
            setBody(body.slice(0, body.length - prefix.length) + handle + " ");
            input.current?.focus();
          }}
        />
      )}
      <ErrorMessage>{error}</ErrorMessage>
      <div className="flex justify-end gap-2">
        {close && (
          <Button type="button" variant="outline" size="sm" onClick={close}>
            {tr("Cancel")}
          </Button>
        )}
        <Button type="submit" size="sm" disabled={pending || !body.trim()}>
          {original ? tr("Save comment") : tr("Post comment")}
        </Button>
      </div>
    </form>
  );
}

function CommentItem({ comment, canEdit }: { comment: Comment; canEdit: boolean }) {
  const tr = useTranslator();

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
          {dateLabel(comment.createdAt, tr.language)}
          {comment.version > 1 && " · " + tr("edited")}
        </time>
        {canEdit && own && (
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={tr("Edit comment")}
            onClick={() => setEditing(true)}
          >
            <Pencil />
          </Button>
        )}
        {canEdit && (own || user.role === "ADMIN") && (
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={tr("Delete comment")}
            onClick={() => setDeleting(true)}
          >
            <Trash2 />
          </Button>
        )}
      </div>
      {editing && canEdit ? (
        <CommentForm taskId={comment.taskId} comment={comment} close={() => setEditing(false)} />
      ) : (
        <Markdown text={comment.body} />
      )}
      {deleting && (
        <Confirm
          title={tr("Delete comment?")}
          close={() => setDeleting(false)}
          action={() => deleteComment(comment.taskId, comment.id, comment.version)}
        >
          {tr("The comment will be permanently removed.")}
        </Confirm>
      )}
    </li>
  );
}

export function TaskComments({ task, canEdit }: { task: TaskDetailData; canEdit: boolean }) {
  const tr = useTranslator();

  return (
    <section aria-label={tr("Comments")} className="space-y-3 border-t pt-5">
      <h3 className="font-semibold">
        {tr("Comments")}{" "}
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
        <p className="text-sm text-muted-foreground">{tr("No comments yet.")}</p>
      )}
    </section>
  );
}

function Mentions({
  taskId,
  prefix,
  insert,
}: {
  taskId: string;
  prefix: string;
  insert: (name: string) => void;
}) {
  const tr = useTranslator();
  const [users, setUsers] = useState<Awaited<ReturnType<typeof mentionOptions>>>([]);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      mentionOptions(taskId, prefix)
        .then((rows) => {
          if (active) setUsers(rows);
        })
        .catch(() => {
          if (active) setUsers([]);
        });
    }, 160);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [prefix, taskId]);
  if (!users.length) return null;
  return (
    <div role="group" aria-label={tr("Mention someone")} className="flex flex-wrap gap-1">
      {users.map((user) => (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          key={user.id}
          title={user.firstName + " " + user.lastName}
          onClick={() => insert(user.username)}
        >
          @{user.username}
        </Button>
      ))}
    </div>
  );
}
