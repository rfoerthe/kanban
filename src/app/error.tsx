"use client";
import { useTranslator } from "@/features/i18n/locale";

import { Button } from "@/components/ui/button";

export default function DataError({ retry }: { retry: () => void }) {
  const tr = useTranslator();

  return (
    <div role="alert" className="m-auto max-w-lg space-y-3 p-8 text-center">
      <h1 className="text-xl font-semibold">{tr("Could not load your workspace")}</h1>
      <p className="text-sm text-muted-foreground">{tr("Check your connection and try again.")}</p>
      <Button onClick={retry}>{tr("Try again")}</Button>
    </div>
  );
}
