"use client";
import { useEffect, useState } from "react";
import { useTranslator } from "@/features/i18n/locale";
import { useWorkspace } from "@/components/workspace";
import { Dialog, DialogTitle, DialogContent } from "@/components/ui/dialog";
import { ActionForm, field } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { selectClass } from "@/components/feedback";
import type { TaskWithRelations } from "@/lib/types";
import { FormError } from "@/components/use-mutation";
import { tryMove } from "../actions";
import { destinationColumns } from "../tool-actions";

type Props = { task: TaskWithRelations; boardId?: string; close: () => void };
export function MoveDialog({ task, boardId, close }: Props) {
  const tr = useTranslator();
  const { boards, user } = useWorkspace();
  const locked =
    user.role !== "ADMIN" && boards.find((b) => b.id === boardId)?.visibility === "RESTRICTED";
  const available = boards.filter((b) => b.canEdit && (!locked || b.id === boardId));
  const [board, setBoard] = useState(boardId ?? available[0]?.id ?? "");
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <DialogContent>
        <DialogTitle>{tr("Move to column")}</DialogTitle>
        <label className="field">
          {tr("Target board")}
          <select
            className={selectClass}
            aria-label={tr("Target board")}
            value={board}
            onChange={(e) => setBoard(e.target.value)}
          >
            {available.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
                {b.visibility === "RESTRICTED" ? " · " + tr("Restricted") : ""}
              </option>
            ))}
          </select>
        </label>
        {board !== boardId && (
          <p className="hint">
            {tr(
              "Moving between boards shares this task, its files and history with the destination. Links to other tasks will be removed."
            )}
          </p>
        )}
        {board ? (
          <Target key={board} board={board} task={task} boardId={boardId} close={close} />
        ) : (
          <p className="hint">{tr("No available columns.")}</p>
        )}
      </DialogContent>
    </Dialog>
  );
}

function useColumns(board: string) {
  const [columns, setColumns] = useState<Awaited<ReturnType<typeof destinationColumns>>>();
  useEffect(() => {
    let active = true;
    destinationColumns(board)
      .then((rows) => {
        if (active) setColumns(rows);
      })
      .catch(() => {
        if (active) setColumns([]);
      });
    return () => {
      active = false;
    };
  }, [board]);
  return columns;
}

export function CopyTarget({ board, current }: { board: string; current: string | null }) {
  const tr = useTranslator();
  const columns = useColumns(board);
  const choices = columns?.filter(
    (c) =>
      !c.requireReady &&
      !(Array.isArray(c.allowedFrom) && c.allowedFrom.length) &&
      !(c.hardLimit && c.wipLimit && c._count.tasks >= c.wipLimit)
  );
  return (
    <label className="field">
      {tr("Target column")}
      <select
        name="targetColumn"
        key={choices?.length ?? -1}
        aria-label={tr("Target column")}
        className={selectClass}
        required
        defaultValue={choices?.find((c) => c.id === current)?.id ?? choices?.[0]?.id ?? ""}
      >
        {!choices?.length && (
          <option value="">{tr(choices ? "No available columns." : "Loading…")}</option>
        )}
        {choices?.map((c) => (
          <option key={c.id} value={c.id}>
            {c.title}
          </option>
        ))}
      </select>
    </label>
  );
}

function Target({ board, task, boardId, close }: Props & { board: string }) {
  const tr = useTranslator();
  const columns = useColumns(board);
  if (!columns) return <p className="hint">{tr("Loading…")}</p>;
  const choices = columns.filter(
    (c) =>
      c.id !== task.columnId &&
      (!Array.isArray(c.allowedFrom) ||
        !c.allowedFrom.length ||
        c.allowedFrom.includes(task.columnId))
  );
  if (!choices.length) return <p className="hint">{tr("No available columns.")}</p>;
  return (
    <ActionForm
      failure={tr("Check the destination, capacity and transition rules.")}
      save={async (data) => {
        const target = choices.find((c) => c.id === field(data, "column"))!;
        const result = await tryMove(
          task.id,
          task.version,
          board === boardId
            ? { columnId: target.id, position: target._count.tasks }
            : { boardId: board, columnId: target.id }
        );
        if (!result.ok) throw new FormError(tr(result.message));
        close();
      }}
    >
      <label className="field">
        {tr("Target column")}
        <select
          name="column"
          required
          aria-label={tr("Target column")}
          className={selectClass}
          defaultValue=""
        >
          <option value="" disabled>
            {tr("Choose a destination")}
          </option>
          {choices.map((c) => (
            <option
              key={c.id}
              value={c.id}
              disabled={!!(c.hardLimit && c.wipLimit && c._count.tasks >= c.wipLimit)}
            >
              {c.title} · {c._count.tasks}
              {c.wipLimit ? " / " + c.wipLimit : ""}
            </option>
          ))}
        </select>
      </label>
      <Button type="submit">{tr("Move task")}</Button>
    </ActionForm>
  );
}
