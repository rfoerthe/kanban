"use client";
import { useTranslator } from "@/features/i18n/locale";
import { Loader2 } from "lucide-react";

export default function Loading() {
  const tr = useTranslator();

  return (
    <div role="status" className="m-auto flex items-center gap-2 p-6 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" /> {tr("Loading…")}
    </div>
  );
}
