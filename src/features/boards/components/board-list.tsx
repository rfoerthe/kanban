"use client";
import { useTranslator } from "@/features/i18n/locale";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Columns3, Plus, LockKeyhole } from "lucide-react";
import { useWorkspace, PageHeader } from "@/components/workspace";
import { Button } from "@/components/ui/button";
import { BoardLibrary, type Templates } from "./board-library";
import { Favorite } from "./favorite";
import { BoardEditor } from "./board-editor";

export function BoardList({ templates }: { templates: Templates }) {
  const tr = useTranslator();

  const { boards, user } = useWorkspace();
  const [creating, setCreating] = useState(false);
  return (
    <>
      <PageHeader title={tr("Boards")}>
        {user.role === "ADMIN" && <BoardLibrary templates={templates} />}
        {user.role === "ADMIN" && (
          <Button onClick={() => setCreating(true)}>
            <Plus />
            {tr("New board")}
          </Button>
        )}
      </PageHeader>
      <div className="flex-1 overflow-y-auto bg-muted/30 p-4 sm:p-7">
        {boards.length === 0 && (
          <div className="mx-auto mt-16 max-w-md space-y-2 text-center">
            <Columns3 className="mx-auto mb-4 size-8 text-muted-foreground" />
            <h2 className="font-semibold">{tr("No boards yet")}</h2>
            <p className="text-sm text-muted-foreground">
              {user.role === "ADMIN"
                ? tr("Create your first board to organize tasks into columns.")
                : tr("Boards you can access will appear here.")}
            </p>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {[...boards]
            .sort((a, b) => Number(b.favorite) - Number(a.favorite))
            .map((board) => (
              <article key={board.id} className="relative min-w-0">
                <span className="absolute right-12 top-4 z-10">
                  <Favorite board={board} />
                </span>
                <Link
                  href={"/boards/" + board.id}
                  prefetch={false}
                  className="group block min-w-0 rounded-xl border bg-card p-5 shadow-xs transition hover:border-ring hover:shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    {board.visibility === "RESTRICTED" ? (
                      <LockKeyhole
                        className="size-5 text-muted-foreground"
                        aria-label={tr("Restricted")}
                      />
                    ) : (
                      <Columns3 className="size-5 text-muted-foreground" />
                    )}
                    <ArrowUpRight className="size-4 text-muted-foreground transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  </div>
                  <h2 className="mt-7 truncate font-semibold">{board.title}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {board._count.columns}{" "}
                    {board._count.columns === 1 ? tr("column") : tr("columns")}
                    {!board.canEdit && " " + tr("· Read only")}
                  </p>
                </Link>
              </article>
            ))}
        </div>
      </div>
      {creating && <BoardEditor templates={templates} close={() => setCreating(false)} />}
    </>
  );
}
