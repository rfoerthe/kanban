"use client";
import { useTranslator } from "@/features/i18n/locale";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Trash2, Play, Pause, Plus, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ActionForm, field, nullable } from "@/components/action-form";
import { ErrorMessage, selectClass } from "@/components/feedback";
import { useMutation } from "@/components/use-mutation";
import { PageHeader, useWorkspace } from "@/components/workspace";
import { addRule, changeRule, runMaintenance } from "./actions";
import type { RuleSet } from "./queries";
import { ruleSchema } from "./schemas";

const triggers = {
  CREATED: "Task created",
  MOVED: "Task moved",
  COMPLETED: "Task completed",
  BLOCKED: "Task blocked",
};
const actions = {
  PRIORITY: "Set priority",
  LABEL: "Add label",
  ASSIGN: "Assign to",
  DUE: "Due in days",
};
const levels = { HIGH: "High", MEDIUM: "Medium", LOW: "Low" };
function Options({ items }: { items: Record<string, string> }) {
  const tr = useTranslator();
  return Object.entries(items).map(([key, title]) => (
    <option key={key} value={key}>
      {tr(title)}
    </option>
  ));
}

export function RulesView({ data }: { data: RuleSet | null }) {
  const tr = useTranslator();

  const { boards, user } = useWorkspace();
  const [action, setAction] = useState("PRIORITY");
  const [status, setStatus] = useState<Awaited<ReturnType<typeof runMaintenance>>>();
  const { pending, run, error } = useMutation();
  const router = useRouter();
  return (
    <>
      <PageHeader title={tr("Automation")} />
      <div className="workspace-body">
        <div className="mx-auto max-w-5xl space-y-4">
          <ErrorMessage>{error}</ErrorMessage>
          {data ? (
            <>
              <div className="tool-row">
                <select
                  aria-label={tr("Automation board")}
                  className={selectClass + " max-w-full"}
                  value={data.id}
                  onChange={(e) => router.push("/automation?board=" + e.target.value)}
                >
                  {boards
                    .filter((b) => b.canManage)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title}
                      </option>
                    ))}
                </select>
                <Link className="text-sm text-primary hover:underline" href={"/boards/" + data.id}>
                  {tr("Open board ↗")}
                </Link>
              </div>
              <section className="panel space-y-4">
                <h2 className="panel-title">{tr("New rule")}</h2>
                <ActionForm
                  save={(d) =>
                    addRule(
                      data.id,
                      ruleSchema.parse({
                        trigger: field(d, "trigger"),
                        action,
                        columnId: nullable(d, "column"),
                        priority: nullable(d, "priority"),
                        value: field(d, "value"),
                      })
                    )
                  }
                  success={tr("Rule added")}
                >
                  <div className="grid gap-3 md:grid-cols-3">
                    <label className="field">
                      {tr("When")}
                      <select name="trigger" className={selectClass}>
                        <Options items={triggers} />
                      </select>
                    </label>
                    <label className="field">
                      {tr("In column")}
                      <select name="column" className={selectClass}>
                        <option value="">{tr("All columns")}</option>
                        {data.columns.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.title}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      {tr("If priority")}
                      <select name="priority" className={selectClass}>
                        <option value="">{tr("All priorities")}</option>
                        <Options items={levels} />
                      </select>
                    </label>
                    <label className="field">
                      {tr("Then")}
                      <select
                        aria-label={tr("Then")}
                        name="action"
                        value={action}
                        onChange={(e) => setAction(e.target.value)}
                        className={selectClass}
                      >
                        <Options items={actions} />
                      </select>
                    </label>
                    <label className="field" key={action}>
                      {tr("Value")}
                      {action === "ASSIGN" ? (
                        <select name="value" className={selectClass} required>
                          {data.users.map((u) => (
                            <option key={u.id} value={u.id}>
                              @{u.username}
                            </option>
                          ))}
                        </select>
                      ) : action === "PRIORITY" ? (
                        <select className={selectClass} name="value">
                          <Options items={levels} />
                        </select>
                      ) : (
                        <Input
                          name="value"
                          required
                          maxLength={32}
                          type={action === "DUE" ? "number" : "text"}
                          min={0}
                          max={9999}
                        />
                      )}
                    </label>
                    <Button type="submit" className="self-end">
                      <Plus />
                      {tr("Add rule")}
                    </Button>
                  </div>
                </ActionForm>
              </section>
              <section className="panel space-y-3">
                <h2 className="panel-title">{tr("Board rules")}</h2>
                {!data.rules.length && <p className="hint">{tr("No rules yet.")}</p>}
                {data.rules.map((rule) => (
                  <div key={rule.id} className="tool-row border-t py-2 text-sm">
                    <div
                      className={
                        "min-w-0 flex-1 break-words " +
                        (!rule.enabled ? "text-muted-foreground" : "")
                      }
                    >
                      {tr(triggers[rule.trigger as keyof typeof triggers])}{" "}
                      {rule.columnId &&
                        " · " +
                          (data.columns.find((c) => c.id === rule.columnId)?.title ?? "—")}{" "}
                      {rule.priority && " · " + rule.priority}{" "}
                      <ArrowRight className="mx-1 inline size-4" />
                      {tr(actions[rule.action as keyof typeof actions])} ·{" "}
                      {rule.action === "ASSIGN"
                        ? (data.users.find((u) => u.id === rule.value)?.username ?? "—")
                        : rule.value}
                    </div>
                    <Button
                      size="sm"
                      disabled={pending}
                      variant="outline"
                      onClick={() =>
                        run(() => changeRule(data.id, rule.id, rule.enabled ? "disable" : "enable"))
                      }
                    >
                      {rule.enabled ? <Pause /> : <Play />}
                      {rule.enabled ? tr("Pause") : tr("Enable")}
                    </Button>
                    <Button
                      size="icon-sm"
                      aria-label={tr("Delete rule")}
                      disabled={pending}
                      variant="ghost"
                      onClick={() => run(() => changeRule(data.id, rule.id, "delete"))}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                ))}
                <p className="hint">
                  {tr(
                    "Rules run once per event. Set automatic archiving in the board workflow settings."
                  )}
                </p>
              </section>
            </>
          ) : (
            <p className="hint">{tr("Create a board to add rules.")}</p>
          )}
          {user.role === "ADMIN" && (
            <section className="panel space-y-3">
              <h2 className="panel-title">{tr("Scheduled work")}</h2>
              <p className="hint">
                {tr(
                  "Process due recurring tasks, reminders and automatic archiving across the workspace."
                )}
              </p>
              <Button
                disabled={pending}
                variant="outline"
                onClick={() => run(async () => setStatus(await runMaintenance()))}
              >
                <Play />
                {tr("Run maintenance")}
              </Button>
              {status && (
                <p className="hint" role="status">
                  {tr("Created")} {status.created} {tr("· Archived")} {status.archived}{" "}
                  {tr("· Reminders")} {status.reminded} {tr("· Failed")} {status.failed}
                </p>
              )}
            </section>
          )}
        </div>
      </div>
    </>
  );
}
