"use client";
import { useTranslator } from "@/features/i18n/locale";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ErrorMessage, selectClass } from "@/components/feedback";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useWorkspace } from "@/components/workspace";
import { useMutation } from "@/components/use-mutation";
import type { BoardVisibility, BoardRole } from "@/lib/types";
import { getBoardAccess, updateBoardAccess } from "../actions";

type Access = Awaited<ReturnType<typeof getBoardAccess>>;

export function BoardAccess({ boardId, close }: { boardId: string; close: () => void }) {
  const tr = useTranslator();

  const [data, setData] = useState<Access>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    getBoardAccess(boardId)
      .then((value) => {
        if (current) setData(value);
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [boardId]);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{tr("Board access")}</DialogTitle>
        </DialogHeader>
        {failed ? (
          <ErrorMessage>{tr("Could not load permissions.")}</ErrorMessage>
        ) : data ? (
          <AccessForm data={data} boardId={boardId} close={close} />
        ) : (
          <p role="status">{tr("Loading permissions…")}</p>
        )}
      </DialogContent>
    </Dialog>
  );
}

function AccessForm({
  data,
  boardId,
  close,
}: {
  data: Access;
  boardId: string;
  close: () => void;
}) {
  const tr = useTranslator();

  const { pending, run, error } = useMutation(
    tr("Unable to save. Reopen this dialog to check for changes.")
  );
  const globalAdmin = useWorkspace().user.role === "ADMIN";
  const [visibility, setVisibility] = useState<BoardVisibility>(data.visibility);
  const [roles, setRoles] = useState<Record<string, BoardRole | "">>(() =>
    Object.fromEntries(data.members.map((member) => [member.userId, member.role]))
  );
  function save() {
    const members = data.accounts.flatMap((account) => {
      const role = roles[account.id];
      return role ? [{ userId: account.id, role }] : [];
    });
    run(async () => {
      await updateBoardAccess(boardId, { visibility, version: data.accessVersion, members });
      close();
    });
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="access">{tr("Visibility")}</Label>
        <select
          className={selectClass}
          value={visibility}
          id="access"
          disabled={!globalAdmin}
          onChange={(e) => setVisibility(e.target.value as BoardVisibility)}
        >
          <option value="TEAM">{tr("Team")}</option>
          <option value="RESTRICTED">{tr("Restricted")}</option>
        </select>
      </div>
      <p className="text-sm text-muted-foreground">
        {visibility === "TEAM"
          ? tr("Everyone can see the board. Users can edit tasks by default.")
          : tr(
              "Only members and administrators can see this board and its archive. People who lose access will be unassigned."
            )}{" "}
        {tr("Administrators always have full access.")}
      </p>
      <div className="max-h-72 divide-y overflow-y-auto">
        {data.accounts.map((account) => (
          <div key={account.id} className="flex items-center justify-between gap-3 py-2">
            <label className="min-w-0 break-words" htmlFor={"member-" + account.id}>
              {account.firstName} {account.lastName}
              <span className="block text-xs text-muted-foreground">@{account.username}</span>
            </label>
            <select
              id={"member-" + account.id}
              className={selectClass}
              aria-label={tr("Access for") + " " + account.username}
              value={roles[account.id] ?? ""}
              disabled={!globalAdmin && roles[account.id] === "MANAGER"}
              onChange={(event) =>
                setRoles({ ...roles, [account.id]: event.target.value as BoardRole | "" })
              }
            >
              <option value="">
                {visibility === "RESTRICTED" ? tr("No access") : tr("Team default")}
              </option>
              <option value="VIEWER">{tr("Viewer")}</option>
              {account.role !== "VIEWER" && <option value="EDITOR">{tr("Editor")}</option>}
              {account.role !== "VIEWER" && (globalAdmin || roles[account.id] === "MANAGER") && (
                <option value="MANAGER">{tr("Board manager")}</option>
              )}
            </select>
          </div>
        ))}
        {!data.accounts.length && (
          <p className="text-sm text-muted-foreground">{tr("No other user accounts yet.")}</p>
        )}
      </div>
      <ErrorMessage>{error}</ErrorMessage>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={close}>
          {tr("Cancel")}
        </Button>
        <Button type="submit" disabled={pending}>
          {tr("Save access")}
        </Button>
      </DialogFooter>
    </form>
  );
}
