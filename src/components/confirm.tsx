"use client";
import { useTranslator } from "@/features/i18n/locale";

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
  const tr = useTranslator();

  const { pending, run, error } = useMutation(
    tr("Unable to complete this action. Check for changes and try again.")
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
            {tr("Cancel")}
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
            {tr(confirm)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
