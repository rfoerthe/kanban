"use client";
import { useTranslator } from "@/features/i18n/locale";

import { useState, useEffect } from "react";
import Link from "next/link";
import { SlidersHorizontal, Search, Bookmark, ChartNoAxesCombined, Trash2, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ActionForm, field } from "@/components/action-form";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useWorkspace, useCanEdit } from "@/components/workspace";
import { selectClass } from "@/components/feedback";
import type { BoardWithColumns } from "@/lib/types";
import { type View, viewSchema, defaultView } from "../views";
import { saveView, removeView } from "../view-actions";
import type { SavedViews } from "../queries";
import { groupsSchema } from "../schemas";
import { Favorite } from "./favorite";

export function BoardToolbar({
  board,
  views,
  view,
  setView,
  filtered,
}: {
  board: BoardWithColumns;
  views: SavedViews;
  view: View;
  setView: (view: View) => void;
  filtered: boolean;
}) {
  const tr = useTranslator();

  const { user, boards } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const editable = useCanEdit(board.id);
  const tasks = board.columns.flatMap((c) => c.tasks);
  const labels = new Map(
    tasks.flatMap((t) => t.labels.map(({ label }) => [label.id, label.name] as const))
  );
  const users = new Map(
    tasks.flatMap((t) =>
      [t.assignee, ...t.people.map((p) => p.user)].flatMap((u) =>
        u ? [[u.id, u.username] as const] : []
      )
    )
  );
  const wip = board.columns
    .filter((c) => c.category === "IN_PROGRESS")
    .reduce((n, c) => n + c.tasks.length, 0);
  const summary = boards.find((b) => b.id === board.id);
  const change = (patch: Partial<View>) => setView({ ...view, ...patch });
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLElement &&
        e.target.closest("input,textarea,select,[contenteditable=true],[role=dialog]")
      )
        return;
      if (e.key === "/" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        document.getElementById("board-filter")?.focus();
      }
      if (e.key === "n" && !e.ctrlKey && !e.metaKey && !e.altKey)
        document.querySelector<HTMLButtonElement>("[data-new-card]:not(:disabled)")?.click();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return (
    <div className="shrink-0 space-y-2 border-b bg-background px-3 py-2 sm:px-5">
      <div className="tool-row">
        {summary && <Favorite board={summary} />}
        <div className="relative min-w-28 flex-1 sm:max-w-64">
          <Search className="absolute left-2 top-2 size-4 text-muted-foreground" />
          <Input
            id="board-filter"
            className="h-8 pl-8"
            aria-label={tr("Search board")}
            placeholder={tr("Search board /")}
            maxLength={200}
            value={view.q}
            onChange={(e) => change({ q: e.target.value })}
          />
        </div>
        <Button
          variant={open || filtered ? "secondary" : "ghost"}
          size="sm"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
        >
          <SlidersHorizontal />
          {tr("Filters")}
        </Button>
        {filtered && (
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={tr("Clear filters")}
            onClick={() => setView(defaultView)}
          >
            <X />
          </Button>
        )}
        <select
          aria-label={tr("Swimlanes")}
          className={selectClass + " h-8 max-w-36"}
          value={view.lane}
          onChange={(e) => change({ lane: e.target.value as View["lane"] })}
        >
          <option value="">{tr("No swimlanes")}</option>
          <option value="assignee">{tr("By assignee")}</option>
          <option value="priority">{tr("By priority")}</option>
          <option value="label">{tr("By label")}</option>
          <option value="project">{tr("By project")}</option>
        </select>
        {views.length > 0 && (
          <select
            className={selectClass + " h-8 max-w-40"}
            aria-label={tr("Saved views")}
            value=""
            onChange={(e) => {
              const parsed = viewSchema.safeParse(
                views.find((v) => v.id === e.target.value)?.filters
              );
              if (parsed.success) setView(parsed.data);
            }}
          >
            <option value="">{tr("Saved views")}</option>
            {views.map((v) => (
              <option key={v.id} value={v.id}>
                {v.title}
                {v.shared ? " · Team" : ""}
              </option>
            ))}
          </select>
        )}
        <Button
          aria-label={tr("Save view")}
          size="icon-sm"
          variant="ghost"
          onClick={() => setSaving(true)}
        >
          <Bookmark />
        </Button>
        <span
          className={
            "ml-auto rounded-full px-2.5 py-1 text-xs font-medium tabular-nums " +
            (board.wipLimit && wip >= board.wipLimit
              ? "bg-amber-100 text-amber-900"
              : "bg-primary/10 text-primary")
          }
        >
          WIP {wip}
          {board.wipLimit ? " / " + board.wipLimit : ""}
        </span>
        {groupsSchema.parse(board.wipGroups ?? []).map((g, i) => {
          const used = board.columns.reduce(
            (n, c) => n + (g.columns.includes(c.id) ? c.tasks.length : 0),
            0
          );
          return (
            <span
              key={i}
              title={
                used >= g.limit
                  ? tr("Additional work in this group will exceed its WIP limit.")
                  : g.title
              }
              className={
                "max-w-48 truncate rounded-full px-2 py-1 text-xs tabular-nums " +
                (used >= g.limit ? "bg-amber-100 text-amber-900" : "bg-muted")
              }
            >
              {g.title} {used} / {g.limit}
            </span>
          );
        })}
        {board.sleDays && (
          <span className="hint">
            SLE {board.slePercent}% · {board.sleDays} {tr("d")}
          </span>
        )}
        <Link
          href={"/analytics?board=" + board.id}
          className={buttonVariants({ size: "icon-sm", variant: "ghost" })}
          aria-label={tr("Board analytics")}
        >
          <ChartNoAxesCombined />
        </Link>
      </div>
      {open && (
        <div className="tool-row pb-1">
          <select
            aria-label={tr("Assignee")}
            className={selectClass + " max-w-48"}
            value={view.assignee}
            onChange={(e) => change({ assignee: e.target.value })}
          >
            <option value="">{tr("All assignees")}</option>
            <option value="me">{tr("Assigned to me")}</option>
            <option value="none">{tr("Unassigned")}</option>
            {[...users].map(([id, name]) => (
              <option key={id} value={id}>
                @{name}
              </option>
            ))}
          </select>
          <select
            aria-label={tr("Priority")}
            className={selectClass}
            value={view.priority}
            onChange={(e) => change({ priority: e.target.value })}
          >
            <option value="">{tr("All priorities")}</option>
            <option value="HIGH">{tr("High")}</option>
            <option value="MEDIUM">{tr("Medium")}</option>
            <option value="LOW">{tr("Low")}</option>
          </select>
          <select
            aria-label={tr("Label")}
            className={selectClass + " max-w-48"}
            value={view.label}
            onChange={(e) => change({ label: e.target.value })}
          >
            <option value="">{tr("All labels")}</option>
            {[...labels].map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <select
            aria-label={tr("Due and blocked")}
            className={selectClass}
            value={view.due}
            onChange={(e) => change({ due: e.target.value as View["due"] })}
          >
            <option value="">{tr("All dates")}</option>
            <option value="blocked">{tr("Blocked")}</option>
            <option value="late">{tr("Overdue")}</option>
            <option value="today">{tr("Due today")}</option>
            <option value="week">{tr("Next 7 days")}</option>
            <option value="none">{tr("No due date")}</option>
          </select>
          <label className="check">
            <input
              type="checkbox"
              checked={view.compact}
              onChange={(e) => change({ compact: e.target.checked })}
            />
            {tr("Compact cards")}
          </label>
          <Button size="sm" variant="ghost" onClick={() => setView(defaultView)}>
            {tr("Reset")}
          </Button>
        </div>
      )}
      {board.definitionOfDone && (
        <details>
          <summary className="hint">{tr("Definition of done")}</summary>
          <p className="whitespace-pre-wrap break-words py-2 text-sm">{board.definitionOfDone}</p>
        </details>
      )}
      {saving && (
        <Dialog
          open
          onOpenChange={(v) => {
            if (!v) setSaving(false);
          }}
        >
          <DialogContent>
            <DialogTitle>{tr("Saved views")}</DialogTitle>
            <ActionForm
              save={async (data) => {
                await saveView(board.id, field(data, "title"), view, data.has("shared"));
                setSaving(false);
              }}
            >
              <label className="field">
                {tr("View name")}
                <Input name="title" maxLength={200} required />
              </label>
              {editable && (
                <label className="check">
                  <input type="checkbox" name="shared" />
                  {tr("Share with this board")}
                </label>
              )}
              <Button type="submit">{tr("Save view")}</Button>
            </ActionForm>
            {views
              .filter((v) => v.userId === user.id || user.role === "ADMIN")
              .map((v) => (
                <ActionForm
                  key={v.id}
                  className="flex items-center justify-between"
                  save={() => removeView(v.id)}
                >
                  <span className="break-all">{v.title}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    type="submit"
                    aria-label={tr("Delete") + " " + v.title}
                  >
                    <Trash2 />
                  </Button>
                </ActionForm>
              ))}
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
