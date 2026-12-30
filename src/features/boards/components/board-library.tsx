"use client";
import { useTranslator } from "@/features/i18n/locale";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Library, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ActionForm, field } from "@/components/action-form";
import { useWorkspace } from "@/components/workspace";
import { selectClass } from "@/components/feedback";
import { removeBoardTemplate, saveBoardTemplate } from "../template-actions";

export type Templates = { id: string; title: string }[];
export function BoardLibrary({ templates }: { templates: Templates }) {
  const tr = useTranslator();

  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { boards } = useWorkspace();
  return (
    <>
      <Button variant="outline" aria-label={tr("Board library")} onClick={() => setOpen(true)}>
        <Library />
        <span className="hidden sm:inline">{tr("Templates & transfer")}</span>
      </Button>
      {open && (
        <Dialog open onOpenChange={setOpen}>
          <DialogContent className="max-h-[90dvh] overflow-y-auto">
            <DialogTitle>{tr("Board library")}</DialogTitle>
            {boards.length > 0 && (
              <ActionForm
                reset
                success={tr("Template saved")}
                save={(d) => saveBoardTemplate(field(d, "board"), field(d, "title"))}
              >
                <label className="field">
                  {tr("Source board")}
                  <select name="board" className={selectClass} required>
                    {boards.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex items-center gap-2">
                  <Input
                    name="title"
                    placeholder={tr("Template name")}
                    aria-label={tr("Template name")}
                    required
                    maxLength={200}
                  />
                  <Button type="submit">{tr("Save template")}</Button>
                </div>
                <p className="hint">
                  {tr(
                    "Templates contain columns, transition rules and workflow settings. Choose a template when creating a board."
                  )}
                </p>
              </ActionForm>
            )}
            {templates.map((t) => (
              <ActionForm
                key={t.id}
                className="tool-row justify-between"
                save={() => removeBoardTemplate(t.id)}
              >
                <span className="min-w-0 flex-1 truncate text-sm">{t.title}</span>
                <Button
                  variant="ghost"
                  type="submit"
                  size="icon-sm"
                  aria-label={tr("Remove") + " " + t.title}
                >
                  <Trash2 />
                </Button>
              </ActionForm>
            ))}
            <section className="space-y-3 border-t pt-3">
              <h3 className="panel-title">{tr("Transfer boards")}</h3>
              {boards.length > 0 && (
                <form
                  action="/api/boards/transfer"
                  method="get"
                  className="flex items-center gap-2"
                >
                  <select
                    aria-label={tr("Board to export")}
                    name="board"
                    className={selectClass + " flex-1"}
                  >
                    {boards.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title}
                      </option>
                    ))}
                  </select>
                  <Button variant="outline" type="submit">
                    {tr("Export JSON")}
                  </Button>
                </form>
              )}
              <ActionForm
                failure={tr("Unable to import. Check the board format and file size.")}
                save={async (d) => {
                  const file = d.get("file");
                  if (!(file instanceof File) || file.size > 32 * 1024 * 1024) throw new Error();
                  const response = await fetch("/api/boards/transfer", {
                    method: "POST",
                    headers: {
                      "X-Kanban-Import": "1",
                      "X-Kanban-Members": d.has("members") ? "yes" : "no",
                      "X-Kanban-Schedules": d.has("schedules") ? "yes" : "no",
                      "Content-Type": "application/json",
                    },
                    body: file,
                  });
                  if (!response.ok) throw new Error();
                  const { id } = await response.json();
                  setOpen(false);
                  router.push("/boards/" + id);
                  router.refresh();
                }}
              >
                <label className="field">
                  {tr("Import JSON")}
                  <Input type="file" accept=".json" name="file" required />
                </label>
                <p className="hint">
                  {tr(
                    "Imports create a restricted board. Review members, assignments, schedules and rules before sharing."
                  )}
                </p>
                <label className="check">
                  <input type="checkbox" name="members" />
                  {tr("Grant access to matching members and assignees by username")}
                </label>
                <label className="check">
                  <input type="checkbox" name="schedules" />
                  {tr("Resume rules, recurrence and automatic archiving")}
                </label>
                <Button type="submit">{tr("Import board")}</Button>
              </ActionForm>
            </section>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
