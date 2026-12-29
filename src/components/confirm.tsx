"use client";

import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { ErrorMessage } from "./feedback";
import { useMutation } from "./use-mutation";

export function Confirm({
  title,
  children,
  close,
  action,
  confirm = "Delete",
}: {
  title: string;
  children: React.ReactNode;
  close: () => void;
  action: () => Promise<void>;
  confirm?: string;
}) {
  const { pending, run, error } = useMutation(
    "Unable to complete this action. Check for changes and try again."
  );
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{children}</DialogDescription>
        </DialogHeader>
        <ErrorMessage>{error}</ErrorMessage>
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={close}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() =>
              run(async () => {
                await action();
                close();
              })
            }
          >
            {confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
