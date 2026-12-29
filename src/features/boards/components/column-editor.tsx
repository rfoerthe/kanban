"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorMessage } from "@/components/feedback";
import { useMutation } from "@/components/use-mutation";
import type { ColumnCategory, ColumnWithTasks } from "@/lib/types";
import { createColumn, updateColumn } from "../actions";
import { CategoryField } from "./column-category";

export function ColumnEditor({
  boardId,
  column,
  close,
}: {
  boardId: string;
  column?: ColumnWithTasks;
  close: () => void;
}) {
  const [title, setTitle] = useState(column?.title ?? "");
  const [category, setCategory] = useState<ColumnCategory>(column?.category ?? "TODO");
  const { pending, run, error } = useMutation();
  function save() {
    run(async () => {
      if (column) await updateColumn(column.id, title, category);
      else await createColumn(boardId, title, category);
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
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{column ? "Edit column" : "Add column"}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <Label htmlFor="column-name">Name</Label>
          <Input
            id="column-name"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            maxLength={200}
            autoFocus
          />
          <CategoryField value={category} onChange={setCategory} />
          <ErrorMessage>{error}</ErrorMessage>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit" disabled={!title.trim() || pending}>
              {column ? "Save" : "Add column"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
