"use client";

import { useState } from "react";
import Link from "next/link";
import { useWorkspace, useCanEdit } from "@/components/workspace";
import { Confirm } from "@/components/confirm";
import { ErrorMessage, selectClass } from "@/components/feedback";
import { useMutation } from "@/components/use-mutation";
import type { BacklogTask } from "@/lib/types";
import { cn } from "@/lib/utils";
import { assignTaskToBoard, unassignTaskFromBoard } from "../actions";

export function TaskBoard({ task }: { task: BacklogTask }) {
  const { boards, user } = useWorkspace();
  const { run, pending, error } = useMutation(
    "Unable to change this assignment. Check the board and try again."
  );
  const [confirm, setConfirm] = useState<string | null>(null);
  const board = task.column?.board;
  const canEdit = useCanEdit(board?.id);
  const restricted = board?.visibility === "RESTRICTED";
  if (!canEdit || task.archivedAt || (restricted && user.role !== "ADMIN")) {
    return board ? (
      <Link className="hover:underline" href={"/boards/" + board.id}>
        {board.title}
      </Link>
    ) : (
      <>{task.adminOnly ? "Admins only" : "No board"}</>
    );
  }

  async function assign(id: string) {
    if (id) await assignTaskToBoard(task.id, id, task.version);
    else await unassignTaskFromBoard(task.id, task.version);
  }

  return (
    <>
      <select
        className={cn(selectClass, "w-full max-w-52 truncate")}
        disabled={pending}
        aria-label={"Board for " + task.title}
        value={board?.id ?? ""}
        onChange={(event) => {
          const id = event.target.value;
          const target = boards.find((b) => b.id === id);
          if (restricted || task.adminOnly || target?.visibility === "RESTRICTED") setConfirm(id);
          else run(() => assign(id));
        }}
      >
        <option value="">
          {task.adminOnly || restricted ? "No board (admins only)" : "No board"}
        </option>
        {boards
          .filter((b) => b.canEdit)
          .map((b) => (
            <option key={b.id} value={b.id} disabled={b._count.columns === 0}>
              {b.title}
              {b.visibility === "RESTRICTED" && " (restricted)"}
              {b._count.columns ? "" : " (no columns)"}
            </option>
          ))}
      </select>
      {confirm !== null && (
        <Confirm
          title="Change task access?"
          close={() => setConfirm(null)}
          confirm="Move task"
          action={() => assign(confirm)}
        >
          {!confirm
            ? "Only administrators will be able to access this task."
            : boards.find((b) => b.id === confirm)?.visibility === "RESTRICTED"
              ? "Only members of the destination board and administrators will see this task, its history and comments. An assignee without access will be removed."
              : "Everyone on the team will be able to see this task, its history and its comments."}
        </Confirm>
      )}
      <ErrorMessage>{error}</ErrorMessage>
    </>
  );
}
