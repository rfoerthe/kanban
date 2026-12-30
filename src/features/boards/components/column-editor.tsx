"use client";
import { useTranslator } from "@/features/i18n/locale";

import { useState } from "react";
import { ActionForm, nullable, optionalNumber, field } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ColumnCategory, ColumnWithTasks } from "@/lib/types";
import { createColumn, updateColumn } from "../actions";
import { CategoryField } from "./column-category";
import { Capacity } from "./flow-editor";

export function ColumnEditor({
  boardId,
  column,
  columns,
  close,
}: {
  boardId: string;
  column?: ColumnWithTasks;
  columns: ColumnWithTasks[];
  close: () => void;
}) {
  const tr = useTranslator();

  const [category, setCategory] = useState<ColumnCategory>(column?.category ?? "TODO");
  const sources = columns.filter((c) => c.id !== column?.id);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{column ? tr("Edit column") : tr("Add column")}</DialogTitle>
        </DialogHeader>
        <ActionForm
          className="space-y-4"
          failure={tr("Check the WIP limit, unfinished tasks and transition rules.")}
          save={async (data) => {
            const policy = {
              wipLimit: optionalNumber(data, "wipLimit"),
              hardLimit: data.has("hardLimit"),
              waiting: data.has("waiting"),
              entryPolicy: nullable(data, "entry"),
              exitPolicy: nullable(data, "exit"),
              allowedFrom: data.getAll("sources").map(String),
              requireReady: data.has("ready"),
            };
            if (column) await updateColumn(column.id, field(data, "title"), category, policy);
            else await createColumn(boardId, field(data, "title"), category, policy);
            close();
          }}
        >
          <label className="field">
            {tr("Name")}
            <Input name="title" defaultValue={column?.title} maxLength={200} required autoFocus />
          </label>
          <CategoryField value={category} onChange={setCategory} />
          <Capacity settings={column} />
          <label className="check">
            <input name="waiting" type="checkbox" defaultChecked={column?.waiting} />
            {tr("Count time here as waiting")}
          </label>
          <label className="check">
            <input name="ready" type="checkbox" defaultChecked={column?.requireReady} />
            {tr("Require resolved blocks, dependencies, subtasks and checks")}
          </label>
          <details className="space-y-3">
            <summary>{tr("Transition rules and policies")}</summary>
            <label className="field">
              {tr("Entry criteria")}
              <Textarea name="entry" defaultValue={column?.entryPolicy ?? ""} maxLength={2000} />
            </label>
            <label className="field">
              {tr("Exit criteria")}
              <Textarea name="exit" defaultValue={column?.exitPolicy ?? ""} maxLength={2000} />
            </label>
            <p className="hint">
              {tr(
                "Accept cards only from selected columns. Leave all unchecked to allow any source."
              )}
            </p>
            {sources.map((c) => (
              <label key={c.id} className="check">
                <input
                  type="checkbox"
                  name="sources"
                  value={c.id}
                  defaultChecked={
                    Array.isArray(column?.allowedFrom) && column.allowedFrom.includes(c.id)
                  }
                />
                {c.title}
              </label>
            ))}
          </details>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              {tr("Cancel")}
            </Button>
            <Button type="submit">{column ? tr("Save") : tr("Add column")}</Button>
          </DialogFooter>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}
