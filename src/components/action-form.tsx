"use client";
import type { ReactNode } from "react";
import { useState } from "react";
import { useMutation } from "./use-mutation";
import { ErrorMessage } from "./feedback";

export function ActionForm({
  children,
  save,
  reset = false,
  success,
  className = "",
  failure,
}: {
  children: ReactNode;
  save: (data: FormData) => Promise<unknown>;
  reset?: boolean;
  success?: string;
  className?: string;
  failure?: string;
}) {
  const { run, pending, error } = useMutation(failure);
  const [saved, setSaved] = useState(false);
  return (
    <form
      className={"space-y-2 " + className}
      onChange={() => setSaved(false)}
      onSubmit={(event) => {
        event.preventDefault();
        const element = event.currentTarget;
        const data = new FormData(element);
        setSaved(false);
        run(async () => {
          await save(data);
          if (reset) element.reset();
          setSaved(true);
        });
      }}
    >
      <fieldset className="contents" disabled={pending}>
        {children}
      </fieldset>
      <ErrorMessage>{error}</ErrorMessage>
      {saved && success && (
        <p className="text-xs text-emerald-700 dark:text-emerald-400" role="status">
          {success}
        </p>
      )}
    </form>
  );
}
export const field = (data: FormData, key: string) => String(data.get(key) ?? "").trim();
export const optionalNumber = (data: FormData, key: string) =>
  field(data, key) ? Number(field(data, key)) : null;
export const nullable = (data: FormData, key: string) => field(data, key) || null;
