"use client";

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
import { createBoard, updateBoard } from "../actions";

export function BoardEditor({
  board,
  close,
}: {
  board?: { id: string; title: string };
  close: () => void;
}) {
  const [title, setTitle] = useState(board?.title ?? "");
  const { run, pending, error } = useMutation();
  const router = useRouter();
  function save() {
    run(async () => {
      if (board) await updateBoard(board.id, title);
      else {
        const created = await createBoard(title);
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
          <DialogTitle>{board ? "Rename board" : "Create board"}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <Label htmlFor="board-name">Name</Label>
          <Input
            id="board-name"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            required
            autoFocus
          />
          <ErrorMessage>{error}</ErrorMessage>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit" disabled={!title.trim() || pending}>
              {board ? "Save" : "Create"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
