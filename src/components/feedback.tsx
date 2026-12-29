import type { ReactNode } from "react";

export function ErrorMessage({ children }: { children: ReactNode }) {
  return children ? (
    <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
      {children}
    </p>
  ) : null;
}

export const selectClass =
  "h-9 min-w-0 rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-60";
