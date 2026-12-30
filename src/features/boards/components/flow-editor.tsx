"use client";
import { useTranslator } from "@/features/i18n/locale";

import { useState } from "react";
import { groupsSchema, type CapacityGroup } from "../schemas";
import { ActionForm, nullable, optionalNumber } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { BoardWithColumns } from "@/lib/types";
import { updateFlow } from "../actions";

export function Capacity({
  settings,
}: {
  settings?: { wipLimit: number | null; hardLimit: boolean };
}) {
  const tr = useTranslator();

  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="field flex-1">
        {tr("WIP limit")}
        <Input
          type="number"
          name="wipLimit"
          min={1}
          max={10000}
          placeholder={tr("Unlimited")}
          defaultValue={settings?.wipLimit ?? ""}
        />
      </label>
      <label className="flex items-center gap-2 pb-2 text-sm">
        <input type="checkbox" name="hardLimit" defaultChecked={settings?.hardLimit} />
        {tr("Enforce limit")}
      </label>
    </div>
  );
}

export function FlowEditor({ board, close }: { board: BoardWithColumns; close: () => void }) {
  const tr = useTranslator();
  const [groups, setGroups] = useState(() => groupsSchema.parse(board.wipGroups ?? []));
  function update(index: number, change: Partial<CapacityGroup>) {
    setGroups(groups.map((g, i) => (index === i ? { ...g, ...change } : g)));
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{tr("Workflow settings")}</DialogTitle>
        </DialogHeader>
        <ActionForm
          failure={tr("Choose at least one column per group.")}
          className="space-y-4"
          save={async (data) => {
            await updateFlow(board.id, {
              wipGroups: groups,
              wipLimit: optionalNumber(data, "wipLimit"),
              hardLimit: data.has("hardLimit"),
              sleDays: optionalNumber(data, "sleDays"),
              slePercent: Number(data.get("slePercent")),
              definitionOfDone: nullable(data, "definitionOfDone"),
              archiveDays: optionalNumber(data, "archiveDays"),
            });
            close();
          }}
        >
          <Capacity settings={board} />
          <p className="hint">
            {tr(
              "The board limit covers all in-progress columns, including blocked cards. Leave it empty for unlimited work."
            )}
          </p>
          <details className="space-y-2">
            <summary>
              {tr("Capacity groups")} · {groups.length}
            </summary>
            {groups.map((g, i) => (
              <div className="space-y-2 rounded-lg border p-3" key={i}>
                <div className="flex items-center gap-2">
                  <Input
                    aria-label={tr("Group name")}
                    placeholder={tr("Group name")}
                    value={g.title}
                    required
                    maxLength={200}
                    onChange={(e) => update(i, { title: e.target.value })}
                  />
                  <Input
                    aria-label={tr("Group limit")}
                    type="number"
                    min={1}
                    max={10000}
                    required
                    className="w-24"
                    value={g.limit || ""}
                    onChange={(e) => update(i, { limit: Number(e.target.value) })}
                  />
                </div>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={g.hard}
                    onChange={(e) => update(i, { hard: e.target.checked })}
                  />
                  {tr("Enforce limit")}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {board.columns.map((c) => (
                    <label key={c.id} className="check min-w-0">
                      <input
                        type="checkbox"
                        checked={g.columns.includes(c.id)}
                        onChange={(e) =>
                          update(i, {
                            columns: e.target.checked
                              ? [...g.columns, c.id]
                              : g.columns.filter((id) => id !== c.id),
                          })
                        }
                      />
                      <span className="truncate">{c.title}</span>
                    </label>
                  ))}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setGroups(groups.filter((_, key) => key !== i))}
                >
                  {tr("Remove group")}
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={groups.length >= 30}
              onClick={() =>
                setGroups([...groups, { title: "", limit: 3, hard: false, columns: [] }])
              }
            >
              {tr("Add group")}
            </Button>
          </details>
          <label className="field">
            {tr("Definition of done")}
            <Textarea
              name="definitionOfDone"
              defaultValue={board.definitionOfDone ?? ""}
              maxLength={2000}
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="field">
              {tr("Expected days")}
              <Input
                type="number"
                name="sleDays"
                min={1}
                max={10000}
                defaultValue={board.sleDays ?? ""}
              />
            </label>
            <label className="field">
              {tr("Probability (%)")}
              <Input
                type="number"
                name="slePercent"
                required
                min={1}
                max={100}
                defaultValue={board.slePercent}
              />
            </label>
          </div>
          <p className="hint">{tr("Cards are flagged at 80% of the expected cycle time.")}</p>
          <label className="field">
            {tr("Archive completed cards after (days)")}
            <Input
              type="number"
              name="archiveDays"
              min={1}
              max={10000}
              defaultValue={board.archiveDays ?? ""}
              placeholder={tr("Off")}
            />
          </label>
          <div className="flex justify-end">
            <Button type="submit">{tr("Save workflow")}</Button>
          </div>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}
