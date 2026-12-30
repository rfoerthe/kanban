"use client";
import { useTranslator } from "@/features/i18n/locale";

import { useState } from "react";
import Link from "next/link";
import { useWorkspace, useCanEdit } from "@/components/workspace";
import { Confirm } from "@/components/confirm";
import { ErrorMessage, selectClass } from "@/components/feedback";
import { FormError, useMutation } from "@/components/use-mutation";
import type { BacklogTask } from "@/lib/types";
import { cn } from "@/lib/utils";
import { tryMove, unassignTaskFromBoard } from "../actions";

export function TaskBoard({ task }: { task: BacklogTask }) {
  const tr = useTranslator();

  const { boards, user } = useWorkspace();
  const { run, pending, error } = useMutation(
    tr("Unable to change this assignment. Check the board and try again.")
  );
  const [confirm, setConfirm] = useState<string | null>(null);
  const board = task.column?.board;
  const canEdit = useCanEdit(board?.id);
  const restricted = board?.visibility === "RESTRICTED";
  const linked = task._count.links > 0 || task._count.inbound > 0;
  if (!canEdit || task.archivedAt || (restricted && user.role !== "ADMIN")) {
    return board ? (
      <Link className="hover:underline" href={"/boards/" + board.id}>
        {board.title}
      </Link>
    ) : (
      <>{task.adminOnly ? tr("Admins only") : tr("No board")}</>
    );
  }

  async function assign(id: string) {
    if (id) {
      const result = await tryMove(task.id, task.version, { boardId: id });
      if (!result.ok) throw new FormError(tr(result.message));
    } else await unassignTaskFromBoard(task.id, task.version);
  }

  return (
    <>
      <select
        className={cn(selectClass, "w-full max-w-52 truncate")}
        disabled={pending}
        aria-label={tr("Board for") + " " + task.title}
        value={board?.id ?? ""}
        onChange={(event) => {
          const id = event.target.value;
          const target = boards.find((b) => b.id === id);
          if (linked || restricted || task.adminOnly || target?.visibility === "RESTRICTED")
            setConfirm(id);
          else run(() => assign(id));
        }}
      >
        <option value="">
          {task.adminOnly || restricted ? tr("No board (admins only)") : tr("No board")}
        </option>
        {boards
          .filter((b) => b.canEdit)
          .map((b) => (
            <option key={b.id} value={b.id} disabled={b._count.columns === 0}>
              {b.title}
              {b.visibility === "RESTRICTED" && " (" + tr("Restricted") + ")"}
              {b._count.columns ? "" : " " + tr("(no columns)")}
            </option>
          ))}
      </select>
      {confirm !== null && (
        <Confirm
          title={tr("Change task access?")}
          close={() => setConfirm(null)}
          confirm={tr("Move task")}
          action={() => assign(confirm)}
        >
          {linked && (
            <span className="mb-2 block">{tr("Links to other tasks will be removed.")}</span>
          )}
          {restricted && !confirm
            ? tr("Only administrators will be able to access this task.")
            : boards.find((b) => b.id === confirm)?.visibility === "RESTRICTED"
              ? tr(
                  "Only members of the destination board and administrators will see this task, its history and comments. An assignee without access will be removed."
                )
              : tr(
                  "Everyone on the team will be able to see this task, its history and its comments."
                )}
        </Confirm>
      )}
      <ErrorMessage>{error}</ErrorMessage>
    </>
  );
}
