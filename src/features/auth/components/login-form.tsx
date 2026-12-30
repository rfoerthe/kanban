"use client";
import { useTranslator, LanguageSelect } from "@/features/i18n/locale";

import { IdentityButtons, type IdentityOptions } from "./identity-buttons";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { login } from "../actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LayoutDashboard, Loader2, AlertCircle } from "lucide-react";

export function LoginForm({
  destination,
  providers,
  failed,
}: {
  destination: string;
  providers: IdentityOptions;
  failed: boolean;
}) {
  const tr = useTranslator();

  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!username.trim() || !password) return;

    setError("");
    setIsSubmitting(true);
    try {
      const result = await login(username.trim(), password);
      if (!result.success) {
        setError(result.error ?? tr("Login failed"));
      } else {
        router.replace(destination);
      }
    } catch {
      setError(tr("An unexpected error occurred"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 px-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <LayoutDashboard className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{tr("Kanban Board")}</h1>
          <p className="text-sm text-muted-foreground">{tr("Sign in to your account")}</p>
        </div>

        <div className="rounded-xl border bg-card p-6 shadow-sm">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                {tr(error)}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="username">{tr("Username")}</Label>
              <Input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={tr("Enter your username")}
                autoComplete="username"
                autoFocus
                disabled={isSubmitting}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">{tr("Password")}</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={tr("Enter your password")}
                autoComplete="current-password"
                disabled={isSubmitting}
              />
            </div>

            <Button
              type="submit"
              className="w-full"
              disabled={!username.trim() || !password || isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {tr("Signing in…")}
                </>
              ) : (
                tr("Sign In")
              )}
            </Button>
          </form>
        </div>
        <LanguageSelect />
        <IdentityButtons providers={providers} failed={failed} next={destination} />
      </div>
    </div>
  );
}
