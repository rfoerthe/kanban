"use client";
import { useTranslator } from "@/features/i18n/locale";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  SlidersHorizontal,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  Users,
  LockKeyhole,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/confirm";
import { PageHeader, useWorkspace } from "@/components/workspace";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { BoardWithColumns } from "@/lib/types";
import { deleteBoard } from "../actions";
import { FlowEditor } from "./flow-editor";
import { BoardEditor } from "./board-editor";
import { BoardAccess } from "./board-access";
import { ColumnEditor } from "./column-editor";

export function BoardHeader({ board }: { board: BoardWithColumns }) {
  const tr = useTranslator();

  const { user, boards } = useWorkspace();
  const manage = boards.find((b) => b.id === board.id)?.canManage;
  const router = useRouter();
  const [dialog, setDialog] = useState<"column" | "rename" | "delete" | "access" | "flow" | null>(
    null
  );
  const close = () => setDialog(null);

  return (
    <>
      <PageHeader title={board.title}>
        {board.visibility === "RESTRICTED" && (
          <LockKeyhole
            className="size-4 text-muted-foreground"
            aria-label={tr("Restricted board")}
          />
        )}
        {manage && (
          <>
            <Button
              size="sm"
              variant="outline"
              aria-label={tr("Add column")}
              onClick={() => setDialog("column")}
            >
              <Plus />
              <span className="hidden sm:inline">{tr("Column")}</span>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button variant="ghost" size="icon" aria-label={tr("Board options")} />}
              >
                <MoreHorizontal />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setDialog("flow")}>
                  <SlidersHorizontal />
                  {tr("Workflow settings")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setDialog("access")}>
                  <Users />
                  {tr("Board access")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setDialog("rename")}>
                  <Pencil />
                  {tr("Rename board")}
                </DropdownMenuItem>
                {user.role === "ADMIN" && (
                  <DropdownMenuItem
                    className="text-destructive"
                    onClick={() => setDialog("delete")}
                  >
                    <Trash2 />
                    {tr("Delete board")}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      </PageHeader>
      {dialog === "flow" && <FlowEditor board={board} close={close} />}
      {dialog === "access" && <BoardAccess boardId={board.id} close={close} />}
      {dialog === "column" && (
        <ColumnEditor columns={board.columns} boardId={board.id} close={close} />
      )}
      {dialog === "rename" && <BoardEditor board={board} close={close} />}
      {dialog === "delete" && (
        <Confirm
          title={tr("Delete board?")}
          close={close}
          action={async () => {
            await deleteBoard(board.id);
            router.replace("/boards");
          }}
        >
          {tr("The columns in “")}
          {board.title}
          {tr("” will be deleted. Tasks, comments and history will be kept without a board.")}{" "}
          {board.visibility === "RESTRICTED" &&
            tr("Only administrators will be able to access them.")}
        </Confirm>
      )}
    </>
  );
}
