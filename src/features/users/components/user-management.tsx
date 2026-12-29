"use client";

import { useState } from "react";
import { KeyRound, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorMessage, selectClass } from "@/components/feedback";
import { useMutation } from "@/components/use-mutation";
import { PageHeader, useWorkspace } from "@/components/workspace";
import type { SafeUser, UserRole } from "@/lib/types";
import { createUser, updateUser, resetPassword, deleteUser } from "../actions";

const roles: Record<UserRole, string> = { ADMIN: "Administrator", USER: "User", VIEWER: "Viewer" };
type Operation =
  { mode: "create"; account?: never } | { mode: "edit" | "reset" | "delete"; account: SafeUser };
const titles = {
  create: "Create user",
  edit: "Edit user",
  reset: "Reset password",
  delete: "Delete user",
};

function UserEditor({ operation, close }: { operation: Operation; close: () => void }) {
  const { mode, account } = operation;
  const { pending, run, error, setError } = useMutation();
  function submit(form: HTMLFormElement) {
    const data = new FormData(form);
    const profile = {
      firstName: String(data.get("firstName")),
      lastName: String(data.get("lastName")),
      username: String(data.get("username")),
      role: String(data.get("role")),
    };
    const password = String(data.get("password"));
    run(async () => {
      const result =
        mode === "create"
          ? await createUser({ ...profile, password })
          : mode === "edit"
            ? await updateUser(account.id, profile)
            : mode === "reset"
              ? await resetPassword(account.id, password)
              : await deleteUser(account.id);
      if (!result.success) return setError(result.error ?? "Could not complete the request.");
      close();
    });
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {titles[mode]}
            {account && " · " + account.username}
          </DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            submit(event.currentTarget);
          }}
        >
          {(mode === "create" || mode === "edit") && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="firstName">First name</Label>
                  <Input
                    id="firstName"
                    name="firstName"
                    required
                    maxLength={100}
                    defaultValue={account?.firstName}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="lastName">Last name</Label>
                  <Input
                    id="lastName"
                    name="lastName"
                    required
                    maxLength={100}
                    defaultValue={account?.lastName}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="username">Username</Label>
                <Input
                  id="username"
                  name="username"
                  autoComplete="off"
                  required
                  maxLength={128}
                  defaultValue={account?.username}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="role">Role</Label>
                <select
                  id="role"
                  name="role"
                  className={selectClass}
                  defaultValue={account?.role ?? "USER"}
                >
                  {Object.entries(roles).map(([role, label]) => (
                    <option value={role} key={role}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
          {(mode === "create" || mode === "reset") && (
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input
                type="password"
                id="password"
                name="password"
                required
                minLength={15}
                maxLength={256}
                autoComplete="new-password"
              />
              <p className="text-xs text-muted-foreground">
                Use 15–256 characters.
                {mode === "reset" && " All existing sessions will be revoked."}
              </p>
            </div>
          )}
          {mode === "delete" && (
            <p>This will permanently remove the account. Assigned tasks will become unassigned.</p>
          )}
          <ErrorMessage>{error}</ErrorMessage>
          <DialogFooter>
            <Button variant="outline" type="button" onClick={close}>
              Cancel
            </Button>
            <Button
              variant={mode === "delete" ? "destructive" : "default"}
              type="submit"
              disabled={pending}
            >
              {mode === "edit" ? "Save changes" : titles[mode]}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function UserManagement({ users }: { users: SafeUser[] }) {
  const { user } = useWorkspace();
  const [operation, setOperation] = useState<Operation | null>(null);
  return (
    <>
      <PageHeader title="Users">
        <Button onClick={() => setOperation({ mode: "create" })}>
          <Plus />
          New user
        </Button>
      </PageHeader>
      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-7">
        <ul className="mx-auto max-w-4xl divide-y rounded-xl border">
          {users.map((account) => (
            <li key={account.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-36 flex-1 break-words">
                <p className="text-sm font-medium">
                  {account.firstName} {account.lastName}
                </p>
                <p className="text-xs text-muted-foreground">@{account.username}</p>
              </div>
              <span className="rounded-md bg-muted px-2 py-1 text-xs">{roles[account.role]}</span>
              <div className="flex gap-1">
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={"Edit " + account.username}
                  onClick={() => setOperation({ mode: "edit", account })}
                >
                  <Pencil />
                </Button>
                {account.id !== user.id && (
                  <>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={"Reset password for " + account.username}
                      onClick={() => setOperation({ mode: "reset", account })}
                    >
                      <KeyRound />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={"Delete " + account.username}
                      onClick={() => setOperation({ mode: "delete", account })}
                    >
                      <Trash2 />
                    </Button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
      {operation && <UserEditor operation={operation} close={() => setOperation(null)} />}
    </>
  );
}
