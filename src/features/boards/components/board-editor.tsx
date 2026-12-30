"use client";
import { useTranslator } from "@/features/i18n/locale";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { ErrorMessage } from "@/components/feedback";
import { useMutation } from "@/components/use-mutation";
import { applyBoardTemplate } from "../template-actions";
import { selectClass } from "@/components/feedback";
import type { Templates } from "./board-library";
import { createBoard, updateBoard } from "../actions";

export function BoardEditor({
  board,
  templates,
  close,
}: {
  templates?: Templates;
  board?: { id: string; title: string };
  close: () => void;
}) {
  const tr = useTranslator();

  const [template, setTemplate] = useState("");
  const [restricted, setRestricted] = useState(false);
  const [title, setTitle] = useState(board?.title ?? "");
  const { run, pending, error } = useMutation();
  const router = useRouter();
  function save() {
    run(async () => {
      if (board) await updateBoard(board.id, title);
      else {
        const visibility = restricted ? "RESTRICTED" : "TEAM";
        const created = template
          ? await applyBoardTemplate(template, title, visibility)
          : await createBoard(title, visibility, tr.language);
        router.push("/boards/" + created.id);
      }
      close();
    });
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{board ? tr("Rename board") : tr("Create board")}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <Label htmlFor="board-name">{tr("Name")}</Label>
          <Input
            id="board-name"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            required
            autoFocus
          />
          {!!templates?.length && (
            <label className="field">
              {tr("Board template")}
              <select
                className={selectClass}
                value={template}
                onChange={(e) => setTemplate(e.target.value)}
              >
                <option value="">{tr("Standard workflow")}</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!board && (
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={restricted}
                onChange={(e) => setRestricted(e.target.checked)}
              />
              <span>
                {tr("Restricted board")}
                <span className="block text-xs text-muted-foreground">
                  {tr("Only administrators can see it until you add members.")}
                </span>
              </span>
            </label>
          )}
          <ErrorMessage>{error}</ErrorMessage>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              {tr("Cancel")}
            </Button>
            <Button type="submit" disabled={!title.trim() || pending}>
              {board ? tr("Save") : tr("Create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
