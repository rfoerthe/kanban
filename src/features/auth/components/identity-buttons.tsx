"use client";
import { useTranslator } from "@/features/i18n/locale";

import { Button } from "@/components/ui/button";
import { ErrorMessage } from "@/components/feedback";
import { startSso, unlinkSso } from "../oidc-actions";
import type { Provider } from "../oidc";

export type IdentityOptions = { key: Provider; label: string; linked?: boolean }[];
export function IdentityButtons({
  providers,
  link = false,
  next = "/boards",
  failed,
}: {
  providers: IdentityOptions;
  link?: boolean;
  next?: string;
  failed?: boolean;
}) {
  const tr = useTranslator();

  if (!providers.length && !failed) return null;
  return (
    <section className="space-y-2 rounded-xl border p-4">
      <h2 className="panel-title">{tr("Single sign-on")}</h2>
      {failed && (
        <ErrorMessage>
          {tr("Could not sign in. Check your connection in Settings or try again.")}
        </ErrorMessage>
      )}
      {providers.map((p) => (
        <form
          key={p.key}
          action={p.linked ? unlinkSso.bind(null, p.key) : startSso.bind(null, p.key, link, next)}
        >
          <Button className="w-full" variant="outline" type="submit">
            {p.linked ? tr("Disconnect") : link ? tr("Connect") : tr("Continue with")} {p.label}
          </Button>
        </form>
      ))}
      {!link && (
        <p className="hint">{tr("Link an account in Settings before your first SSO sign-in.")}</p>
      )}
    </section>
  );
}
