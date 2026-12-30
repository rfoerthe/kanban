"use client";
import { useTranslator } from "@/features/i18n/locale";

import { useRouter } from "next/navigation";
import { Sheet, SheetTitle, SheetContent } from "@/components/ui/sheet";

export function TaskPane({ boardId, children }: { boardId: string; children: React.ReactNode }) {
  const tr = useTranslator();

  const router = useRouter();
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) router.replace("/boards/" + boardId, { scroll: false });
      }}
    >
      <SheetContent className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-3xl">
        <SheetTitle className="sr-only">{tr("Task details")}</SheetTitle>
        {children}
      </SheetContent>
    </Sheet>
  );
}
