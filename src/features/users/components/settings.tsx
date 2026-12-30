"use client";
import { useTranslator, LanguageSelect } from "@/features/i18n/locale";

import { IdentityButtons, type IdentityOptions } from "@/features/auth/components/identity-buttons";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/workspace";
import { useMutation } from "@/components/use-mutation";
import { ErrorMessage } from "@/components/feedback";
import { changePassword } from "@/features/auth/actions";
import type { SafeUser } from "@/lib/types";

export function Settings({
  user,
  providers,
  failed,
}: {
  user: SafeUser;
  providers: IdentityOptions;
  failed: boolean;
}) {
  const tr = useTranslator();

  const { pending, run, error, setError } = useMutation();
  const [changed, setChanged] = useState(false);
  function submit(form: HTMLFormElement) {
    setChanged(false);
    const data = new FormData(form);
    const password = String(data.get("password"));
    if (password !== data.get("repeat")) return setError(tr("New passwords do not match."));
    run(async () => {
      const result = await changePassword(String(data.get("current")), password);
      if (!result.success) return setError(result.error ?? tr("Could not change your password."));
      form.reset();
      setChanged(true);
    });
  }
  return (
    <>
      <PageHeader title={tr("Settings")} />
      <div className="flex-1 overflow-y-auto p-4 sm:p-7">
        <div className="mx-auto max-w-lg space-y-6">
          <section className="rounded-xl border p-5">
            <h2 className="break-words font-semibold">
              {user.firstName} {user.lastName}
            </h2>
            <p className="mt-1 break-words text-sm text-muted-foreground">
              @{user.username} · {user.role}
            </p>
          </section>
          <section className="panel">
            <LanguageSelect />
          </section>
          <IdentityButtons providers={providers} failed={failed} link />
          <form
            className="space-y-4 rounded-xl border p-5"
            onSubmit={(event) => {
              event.preventDefault();
              submit(event.currentTarget);
            }}
          >
            <h2 className="font-semibold">{tr("Change password")}</h2>
            <p className="text-sm text-muted-foreground">
              {tr("Use 15–256 characters. Changing your password signs you out on other devices.")}
            </p>
            <input type="hidden" name="username" value={user.username} autoComplete="username" />
            <Label htmlFor="current">{tr("Current password")}</Label>
            <Input
              type="password"
              id="current"
              name="current"
              required
              autoComplete="current-password"
            />
            <Label htmlFor="new-password">{tr("New password")}</Label>
            <Input
              type="password"
              id="new-password"
              name="password"
              minLength={15}
              maxLength={256}
              required
              autoComplete="new-password"
            />
            <Label htmlFor="repeat">{tr("Confirm password")}</Label>
            <Input
              type="password"
              id="repeat"
              name="repeat"
              minLength={15}
              maxLength={256}
              required
              autoComplete="new-password"
            />
            <ErrorMessage>{error}</ErrorMessage>
            {changed && (
              <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">
                {tr("Password changed.")}
              </p>
            )}
            <Button type="submit" disabled={pending}>
              {tr("Change password")}
            </Button>
          </form>
        </div>
      </div>
    </>
  );
}
