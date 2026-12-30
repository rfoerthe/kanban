"use client";
import { useTranslator } from "@/features/i18n/locale";

import { ActionForm, field } from "@/components/action-form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { joinBoard } from "./invitations";

export function Join({ username }: { username?: string }) {
  const tr = useTranslator();

  return (
    <main className="grid min-h-dvh place-items-center bg-muted/40 p-4">
      <div className="panel w-full max-w-sm space-y-4">
        <h1 className="text-xl font-semibold">{tr("Join a board")}</h1>
        <ActionForm
          className="space-y-3"
          failure={tr(
            "Check the invitation, your username and your password. Links expire after seven days."
          )}
          save={async (d) => {
            const id = await joinBoard(
              location.hash.slice(1),
              username
                ? undefined
                : {
                    username: field(d, "username"),
                    firstName: field(d, "first"),
                    lastName: field(d, "last"),
                    password: String(d.get("password")),
                  }
            );
            if (!id) throw new Error("Invitation unavailable");
            location.replace("/boards/" + id);
          }}
        >
          {username ? (
            <p className="text-sm">@{username}</p>
          ) : (
            <>
              <p className="hint">
                {tr("Already registered? Sign in first, then reopen the invitation.")}
              </p>
              <label className="field">
                {tr("First name")}
                <Input name="first" required maxLength={100} />
              </label>
              <label className="field">
                {tr("Last name")}
                <Input name="last" required maxLength={100} />
              </label>
              <label className="field">
                {tr("Username")}
                <Input name="username" required maxLength={128} autoComplete="username" />
              </label>
              <label className="field">
                {tr("Password")}
                <Input
                  name="password"
                  type="password"
                  required
                  minLength={15}
                  maxLength={256}
                  autoComplete="new-password"
                />
              </label>
              <p className="hint">{tr("Use 15–256 characters.")}</p>
            </>
          )}
          <Button type="submit">{tr("Accept invitation")}</Button>
        </ActionForm>
        {!username && (
          <Link className="block text-sm hover:underline" href="/login">
            {tr("Sign In")}
          </Link>
        )}
      </div>
    </main>
  );
}
