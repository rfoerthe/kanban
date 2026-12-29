"use client";

import { CategoryField } from "./column-category";
import type { ColumnCategory } from "@/lib/types";
import { useState } from "react";
import { useBoardStore } from "@/features/boards/store";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";
import type { ColumnWithTasks } from "@/lib/types";

interface EditColumnDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  column: ColumnWithTasks;
}

export function EditColumnDialog(props: EditColumnDialogProps) {
  return props.open ? <Editor key={props.column.id} {...props} /> : null;
}

function Editor({
  open,
  onOpenChange,
  column,
}: EditColumnDialogProps) {
  const { updateColumn } = useBoardStore();
  const [category, setCategory] = useState<ColumnCategory>(column.category);
  const [title, setTitle] = useState(column.title);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    setIsSubmitting(true);
    try {
      await updateColumn(column.id, title.trim(), category);
      onOpenChange(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[400px]">
        <DialogHeader>
          <DialogTitle>Edit Column</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <div className="py-4">
            <Label htmlFor="column-title">Title</Label>
            <Input
              id="column-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Column title"
              className="mt-1.5"
              autoFocus
            />
          </div>
          <CategoryField value={category} onChange={setCategory} />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!title.trim() || isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving…
                </>
              ) : (
                "Save"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
