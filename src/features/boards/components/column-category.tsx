"use client";
import { useTranslator } from "@/features/i18n/locale";
import type { ColumnCategory } from "@/lib/types";
import { Label } from "@/components/ui/label";

export function CategoryField({
  value,
  onChange,
}: {
  value: ColumnCategory;
  onChange: (value: ColumnCategory) => void;
}) {
  const tr = useTranslator();

  return (
    <div className="mb-4 space-y-1.5">
      <Label htmlFor="column-category">{tr("Workflow stage")}</Label>
      <select
        className="h-9 w-full rounded-md border bg-background px-2 text-sm"
        id="column-category"
        value={value}
        onChange={(event) => onChange(event.target.value as ColumnCategory)}
      >
        <option value="TODO">{tr("To do")}</option>
        <option value="IN_PROGRESS">{tr("In progress")}</option>
        <option value="DONE">{tr("Done")}</option>
      </select>
      <p className="text-xs text-muted-foreground">
        {tr("Done completes every task in this column. Other stages keep tasks open.")}
      </p>
    </div>
  );
}
