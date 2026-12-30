"use client";
import { useTranslator } from "@/features/i18n/locale";

import { useState } from "react";
import Link from "next/link";
import { Users, ScrollText, Mail, Trash2 } from "lucide-react";
import { PageHeader, useWorkspace } from "@/components/workspace";
import { ActionForm, field } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { selectClass } from "@/components/feedback";
import { Confirm } from "@/components/confirm";
import { dateLabel } from "@/features/tasks/components/task-badges";
import type { Administration } from "./queries";
import { invite, revokeInvite } from "./invitations";
import { saveTeam } from "./teams";

export function AdminWorkspace({ data }: { data: Administration }) {
  const tr = useTranslator();

  const { boards } = useWorkspace();
  const [teamId, setTeamId] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [link, setLink] = useState("");
  const team = data.teams.find((t) => t.id === teamId);
  return (
    <>
      <PageHeader title={tr("Administration")} />
      <div className="workspace-body">
        <div className="mx-auto max-w-6xl space-y-4">
          <div className="grid items-start gap-4 xl:grid-cols-2">
            <section className="panel space-y-3">
              <h2 className="panel-title tool-row">
                <Users className="size-4" />
                {tr("Teams")}
              </h2>
              <select
                aria-label={tr("Choose team")}
                value={teamId}
                className={selectClass + " w-full"}
                onChange={(e) => setTeamId(e.target.value)}
              >
                <option value="">{tr("New team")}</option>
                {data.teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
              <ActionForm
                key={teamId}
                success={tr("Team saved")}
                className="space-y-4"
                save={async (d) => {
                  const grants = boards.flatMap((b) => {
                    const role = d.get("grant-" + b.id);
                    return role === "EDITOR" || role === "VIEWER"
                      ? [{ boardId: b.id, role: role as "EDITOR" | "VIEWER" }]
                      : [];
                  });
                  const id = await saveTeam(teamId || null, {
                    title: field(d, "title"),
                    users: d.getAll("users").map(String),
                    grants,
                  });
                  setTeamId(id);
                }}
              >
                <label className="field">
                  {tr("Team name")}
                  <Input required name="title" defaultValue={team?.title} maxLength={200} />
                </label>
                <div className="max-h-44 space-y-2 overflow-auto rounded-lg border p-3">
                  {data.users.map((u) => (
                    <label key={u.id} className="check">
                      <input
                        name="users"
                        type="checkbox"
                        value={u.id}
                        defaultChecked={team?.members.some((m) => m.userId === u.id)}
                      />{" "}
                      {u.firstName} {u.lastName} · @{u.username}
                    </label>
                  ))}
                </div>
                <div className="max-h-56 space-y-2 overflow-auto">
                  {boards.map((b) => (
                    <label key={b.id} className="tool-row justify-between text-sm">
                      <span className="min-w-0 flex-1 truncate">{b.title}</span>
                      <select
                        name={"grant-" + b.id}
                        className={selectClass}
                        defaultValue={team?.boards.find((g) => g.boardId === b.id)?.role ?? ""}
                      >
                        <option value="">{tr("No grant")}</option>
                        <option value="VIEWER">{tr("Viewer")}</option>
                        <option value="EDITOR">{tr("Editor")}</option>
                      </select>
                    </label>
                  ))}
                </div>
                <p className="hint">
                  {tr(
                    "Individual roles take precedence. Team grants extend access to restricted boards. Global viewers always have read-only access."
                  )}
                </p>
                <div className="tool-row">
                  <Button type="submit">{tr("Save team")}</Button>
                  {team && (
                    <Button variant="destructive" type="button" onClick={() => setDeleting(true)}>
                      {tr("Delete team")}
                    </Button>
                  )}
                </div>
              </ActionForm>
              {team && deleting && (
                <Confirm
                  title={tr("Delete team?")}
                  close={() => setDeleting(false)}
                  action={async () => {
                    await saveTeam(team.id, null);
                    setTeamId("");
                  }}
                >
                  {tr("Members may lose access to restricted boards.")}
                </Confirm>
              )}
            </section>
            <section className="panel space-y-4">
              <h2 className="tool-row panel-title">
                <Mail className="size-4" />
                {tr("Board invitations")}
              </h2>
              <ActionForm
                className="space-y-3"
                success={tr("Invitation created")}
                save={async (d) => {
                  const path = await invite(
                    {
                      boardId: field(d, "board"),
                      email: field(d, "email"),
                      role: field(d, "role") === "VIEWER" ? "VIEWER" : "EDITOR",
                    },
                    d.has("send")
                  );
                  setLink(path ? location.origin + path : "");
                }}
              >
                <label className="field">
                  {tr("Board")}
                  <select className={selectClass} name="board" required>
                    {boards.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  {tr("Email")}
                  <Input name="email" type="email" required />
                </label>
                <label className="field">
                  {tr("Role")}
                  <select name="role" className={selectClass}>
                    <option value="VIEWER">{tr("Viewer")}</option>
                    <option value="EDITOR">{tr("Editor")}</option>
                  </select>
                </label>
                <p className="hint">
                  {tr(
                    "Anyone with the one-time link can join for seven days. New accounts also see all team boards."
                  )}
                </p>
                <label className="check">
                  <input type="checkbox" name="send" disabled={!data.mail} />
                  {tr("Send by email")}
                </label>
                {!data.mail && (
                  <p className="hint">
                    {tr("Email is not configured. You can copy a link instead.")}
                  </p>
                )}
                <Button type="submit" disabled={!boards.length}>
                  {tr("Create invitation")}
                </Button>
              </ActionForm>
              {link && (
                <div className="rounded-lg bg-muted p-3">
                  <code className="block select-all break-all text-xs">{link}</code>
                  <Button size="sm" variant="ghost" onClick={() => setLink("")}>
                    {tr("Hide link")}
                  </Button>
                </div>
              )}
              {data.invites.map((i) => (
                <div key={i.id} className="tool-row border-t py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{i.email}</p>
                    <p className="hint">
                      {boards.find((b) => b.id === i.boardId)?.title} ·{" "}
                      {dateLabel(i.expiresAt, tr.language)}
                    </p>
                  </div>
                  <ActionForm
                    save={async () => {
                      await revokeInvite(i.id);
                      setLink("");
                    }}
                  >
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      type="submit"
                      aria-label={tr("Revoke invitation")}
                    >
                      <Trash2 />
                    </Button>
                  </ActionForm>
                </div>
              ))}
            </section>
          </div>
          <section className="panel space-y-3">
            <h2 className="tool-row panel-title">
              <ScrollText className="size-4" />
              {tr("Audit log ·")} {data.count}
            </h2>
            <ol className="divide-y">
              {data.log.map((row) => (
                <li
                  key={row.id}
                  className="grid gap-1 py-2 text-sm md:grid-cols-[12rem_1fr_1.5fr_2fr]"
                >
                  <time className="hint">
                    {row.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC
                  </time>
                  <span className="truncate">{row.actor}</span>
                  <b className="truncate text-xs">{row.action}</b>
                  <span className="break-all font-mono text-xs">{row.target}</span>
                </li>
              ))}
            </ol>
            <nav className="tool-row text-sm">
              {data.page > 1 && (
                <Link href={"/admin/workspace?page=" + (data.page - 1)}>{tr("Previous")}</Link>
              )}
              {data.page * 50 < data.count && (
                <Link href={"/admin/workspace?page=" + (data.page + 1)}>{tr("Next")}</Link>
              )}
            </nav>
          </section>
        </div>
      </div>
    </>
  );
}
