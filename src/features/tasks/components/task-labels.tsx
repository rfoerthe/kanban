"use client";
import { useTranslator } from "@/features/i18n/locale";

import { useId, useState } from "react";
import { X, Plus } from "lucide-react";
import type { LabelColor, TaskWithRelations, TaskLabel } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ErrorMessage, selectClass } from "@/components/feedback";
import { useMutation } from "@/components/use-mutation";
import { addTaskLabel, removeTaskLabel } from "../collaboration-actions";

const palette: Record<LabelColor, string> = {
  SLATE: "bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200",
  BLUE: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200",
  GREEN: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200",
  AMBER: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
  ROSE: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200",
  VIOLET: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200",
};

export function LabelList({
  task,
  remove,
}: {
  task: TaskWithRelations;
  remove?: (id: string) => void;
}) {
  const tr = useTranslator();

  if (!task.labels.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1">
      {task.labels.map(({ label }) => (
        <span
          key={label.id}
          className={cn(
            "inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
            palette[label.color]
          )}
        >
          <span className="min-w-0 break-words">{label.name}</span>
          {remove && (
            <button
              aria-label={tr("Remove label") + " " + label.name}
              onClick={() => remove(label.id)}
            >
              <X className="size-3" />
            </button>
          )}
        </span>
      ))}
    </div>
  );
}

export function TaskLabels({
  task,
  options,
  canEdit,
}: {
  task: TaskWithRelations;
  options: TaskLabel[];
  canEdit: boolean;
}) {
  const tr = useTranslator();

  const id = useId();
  const [name, setName] = useState("");
  const [color, setColor] = useState<LabelColor>("BLUE");
  const { pending, run, error } = useMutation(
    tr("Could not change labels. Check for changes and try again.")
  );
  const match = options.find((label) => label.name.toLowerCase() === name.trim().toLowerCase());
  const assigned = task.labels.some(({ label }) => label.id === match?.id);

  function add() {
    run(async () => {
      await addTaskLabel(task.id, task.version, { name, color: match?.color ?? color });
      setName("");
    });
  }
  function remove(labelId: string) {
    run(async () => {
      await removeTaskLabel(task.id, task.version, labelId);
    });
  }

  return (
    <section aria-label={tr("Labels")} className="space-y-2">
      <h3 className="text-xs font-medium text-muted-foreground">{tr("Labels")}</h3>
      <LabelList task={task} remove={canEdit && !pending ? remove : undefined} />
      {!canEdit && !task.labels.length && <span>—</span>}
      {canEdit && (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            add();
          }}
        >
          <Input
            aria-label={tr("Label name")}
            list={id}
            maxLength={32}
            placeholder={tr("New or existing label")}
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            disabled={pending}
          />
          <datalist id={id}>
            {options.map((item) => (
              <option value={item.name} key={item.id} />
            ))}
          </datalist>
          <div className="flex items-center gap-2">
            <select
              aria-label={tr("Label color")}
              className={cn(selectClass, "flex-1", palette[match?.color ?? color])}
              value={match?.color ?? color}
              disabled={pending || !!match}
              onChange={(event) => setColor(event.target.value as LabelColor)}
            >
              {Object.keys(palette).map((value) => (
                <option key={value} value={value}>
                  {tr(value[0] + value.slice(1).toLowerCase())}
                </option>
              ))}
            </select>
            <Button
              type="submit"
              size="sm"
              variant="outline"
              aria-label={tr("Add label")}
              disabled={pending || !name.trim() || assigned}
            >
              <Plus />
              {tr("Add")}
            </Button>
          </div>
          <ErrorMessage>{error}</ErrorMessage>
        </form>
      )}
    </section>
  );
}
