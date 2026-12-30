"use client";
import { useTranslator } from "@/features/i18n/locale";

import { useState } from "react";
import { KeyRound, Plug, ExternalLink, CalendarDays, Trash2 } from "lucide-react";
import { PageHeader, useWorkspace } from "@/components/workspace";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ActionForm, field } from "@/components/action-form";
import { selectClass, ErrorMessage } from "@/components/feedback";
import { useMutation } from "@/components/use-mutation";
import { Confirm } from "@/components/confirm";
import { dateLabel } from "@/features/tasks/components/task-badges";
import {
  createCalendarFeed,
  createToken,
  revokeToken,
  toggleIntegration,
  flushDeliveries,
} from "./actions";

type Props = {
  tokens: {
    id: string;
    title: string;
    expiresAt: Date;
    writable: boolean;
    calendarOnly: boolean;
  }[];
  targets: { key: string; configured: boolean }[];
  endpoints: { destination: string; boardId: string; _count: { deliveries: number } }[];
  sending: boolean;
};
export function Integrations({ tokens, targets, endpoints, sending }: Props) {
  const tr = useTranslator();

  const { user, boards } = useWorkspace();
  const [token, setToken] = useState("");
  const [calendarLink, setCalendarLink] = useState("");
  const [board, setBoard] = useState(boards[0]?.id ?? "");
  const [confirm, setConfirm] = useState("");
  const [result, setResult] = useState<{ sent: number; failed: number }>();
  const { run, error, pending } = useMutation();
  return (
    <>
      <PageHeader title={tr("Integrations")} />
      <div className="workspace-body">
        <div className="mx-auto grid max-w-6xl items-start gap-4 xl:grid-cols-2">
          <section className="panel space-y-4">
            <h2 className="panel-title tool-row">
              <KeyRound className="size-4" />
              {tr("Personal API tokens")}
            </h2>
            <p className="hint">
              {tr(
                "Tokens inherit your current board permissions. Store them securely. The full value is only shown once."
              )}
            </p>
            <ActionForm
              reset
              save={async (d) =>
                setToken(
                  await createToken(field(d, "title"), d.has("write"), Number(d.get("days")))
                )
              }
            >
              <label className="field">
                {tr("Token name")}
                <Input name="title" required maxLength={200} />
              </label>
              <label className="field">
                {tr("Valid for (days)")}
                <Input type="number" defaultValue={30} name="days" min={1} max={365} required />
              </label>
              {user.role !== "VIEWER" && (
                <label className="check">
                  <input type="checkbox" name="write" />
                  {tr("Allow task changes")}
                </label>
              )}
              <Button type="submit">{tr("Create token")}</Button>
            </ActionForm>
            {token && (
              <div className="space-y-2 rounded-lg border p-3">
                <code className="block select-all break-all text-xs">{token}</code>
                <Button size="sm" onClick={() => setToken("")}>
                  {tr("Hide permanently")}
                </Button>
              </div>
            )}
            {tokens
              .filter((t) => !t.calendarOnly)
              .map((t) => (
                <div key={t.id} className="tool-row border-t pt-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{t.title}</p>
                    <p className="hint">
                      {t.writable ? tr("Read and write") : tr("Read only")} ·{" "}
                      {dateLabel(t.expiresAt, tr.language)}
                    </p>
                  </div>
                  <ActionForm
                    save={async () => {
                      await revokeToken(t.id);
                      setToken("");
                    }}
                  >
                    <Button type="submit" variant="outline" size="sm">
                      <Trash2 />
                      {tr("Revoke")}
                    </Button>
                  </ActionForm>
                </div>
              ))}
            <details className="space-y-3">
              <summary>{tr("REST API")}</summary>
              <p className="hint">
                {tr("Send the token in the Authorization header using Bearer authentication.")}
              </p>
              <pre className="overflow-auto rounded-lg bg-muted p-3 text-xs">
                GET /api/v1/boards{"\n"}GET /api/v1/tasks?page=1{"\n"}POST /api/v1/tasks{"\n"}PATCH
                /api/v1/tasks/ID{"\n"}POST /api/v1/tasks/ID/move
              </pre>
            </details>
          </section>
          <div className="space-y-4">
            <section className="panel space-y-3">
              <h2 className="panel-title tool-row">
                <CalendarDays className="size-4" />
                {tr("Calendar")}
              </h2>
              <p className="hint">{tr("Download due dates for open tasks on your boards.")}</p>
              <a
                download
                href="/api/export/ics"
                className={buttonVariants({ size: "sm", variant: "outline" })}
              >
                <ExternalLink />
                {tr("Download iCal")}
              </a>
              <details className="space-y-3">
                <summary>{tr("Subscribe to my tasks")}</summary>
                <p className="hint">
                  {tr(
                    "Anyone with the link can see your assigned task titles and due dates for 90 days. Keep it private."
                  )}
                </p>
                <ActionForm
                  save={async () => {
                    const key = await createCalendarFeed();
                    setCalendarLink(location.origin + "/api/calendar/" + key + ".ics");
                  }}
                >
                  <Button type="submit" variant="outline" size="sm">
                    {tr("Generate private link")}
                  </Button>
                </ActionForm>
                {calendarLink && (
                  <div className="space-y-2">
                    <code className="block select-all break-all text-xs">{calendarLink}</code>
                    <Button size="sm" onClick={() => setCalendarLink("")}>
                      {tr("Hide permanently")}
                    </Button>
                  </div>
                )}
              </details>
              {tokens
                .filter((t) => t.calendarOnly)
                .map((feed) => (
                  <div key={feed.id} className="tool-row border-t pt-2">
                    <span className="hint flex-1">
                      iCal · {dateLabel(feed.expiresAt, tr.language)}
                    </span>
                    <ActionForm
                      save={async () => {
                        await revokeToken(feed.id);
                        setCalendarLink("");
                      }}
                    >
                      <Button type="submit" size="sm" variant="outline">
                        {tr("Revoke")}
                      </Button>
                    </ActionForm>
                  </div>
                ))}
            </section>
            {user.role === "ADMIN" && (
              <section className="panel space-y-3">
                <h2 className="panel-title tool-row">
                  <Plug className="size-4" />
                  {tr("Outbound connections")}
                </h2>
                <p className="hint">
                  {tr(
                    "GitHub and GitLab create issues for new cards. Chat and webhook destinations receive task events."
                  )}
                </p>
                {!sending && (
                  <p className="hint">{tr("Sending is disabled in this environment.")}</p>
                )}
                <select
                  className={selectClass + " w-full"}
                  aria-label={tr("Integration board")}
                  value={board}
                  onChange={(e) => setBoard(e.target.value)}
                >
                  {boards.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title}
                    </option>
                  ))}
                </select>
                {targets.map(({ key, configured }) => {
                  const active = endpoints.find(
                    (c) => c.boardId === board && c.destination === key
                  );
                  return (
                    <div key={key} className="tool-row border-t py-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{key}</p>
                        <p className="hint">
                          {active
                            ? active._count.deliveries + " " + tr("pending")
                            : configured
                              ? tr("Available")
                              : tr("Setup required")}
                        </p>
                      </div>
                      <Button
                        disabled={pending || !board || (!active && !configured)}
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          active ? run(() => toggleIntegration(board, key, false)) : setConfirm(key)
                        }
                      >
                        {active ? tr("Disconnect") : tr("Connect")}
                      </Button>
                    </div>
                  );
                })}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!sending || pending}
                  onClick={() => run(async () => setResult(await flushDeliveries()))}
                >
                  {tr("Send pending deliveries")}
                </Button>
                {result && (
                  <p className="hint">
                    {tr("Sent")} {result.sent} {tr("· Failed")} {result.failed}
                  </p>
                )}
                <ErrorMessage>{error}</ErrorMessage>
                {confirm && (
                  <Confirm
                    title={tr("Connect") + " " + confirm + "?"}
                    close={() => setConfirm("")}
                    action={() => toggleIntegration(board, confirm, true)}
                    confirm={tr("Connect")}
                  >
                    {tr(
                      "Task titles and identifiers from this board will be shared with the configured external destination."
                    )}
                  </Confirm>
                )}
              </section>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
