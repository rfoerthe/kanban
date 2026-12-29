"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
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
import { BoardEditor } from "./board-editor";
import { ColumnEditor } from "./column-editor";

export function BoardHeader({ board }: { board: BoardWithColumns }) {
  const { user } = useWorkspace();
  const router = useRouter();
  const [dialog, setDialog] = useState<"column" | "rename" | "delete" | null>(null);
  const close = () => setDialog(null);

  return (
    <>
      <PageHeader title={board.title}>
        {user.role === "ADMIN" && (
          <>
            <Button
              size="sm"
              variant="outline"
              aria-label="Add column"
              onClick={() => setDialog("column")}
            >
              <Plus />
              <span className="hidden sm:inline">Column</span>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button variant="ghost" size="icon" aria-label="Board options" />}
              >
                <MoreHorizontal />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setDialog("rename")}>
                  <Pencil />
                  Rename board
                </DropdownMenuItem>
                <DropdownMenuItem className="text-destructive" onClick={() => setDialog("delete")}>
                  <Trash2 />
                  Delete board
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      </PageHeader>
      {dialog === "column" && <ColumnEditor boardId={board.id} close={close} />}
      {dialog === "rename" && <BoardEditor board={board} close={close} />}
      {dialog === "delete" && (
        <Confirm
          title="Delete board?"
          close={close}
          action={async () => {
            await deleteBoard(board.id);
            router.replace("/boards");
          }}
        >
          The columns in “{board.title}” will be deleted. Its tasks and their history will remain in
          Tasks without a board.
        </Confirm>
      )}
    </>
  );
}
