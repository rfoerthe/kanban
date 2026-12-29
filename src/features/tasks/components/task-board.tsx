"use client";

import Link from "next/link";
import { useWorkspace } from "@/components/workspace";
import { ErrorMessage, selectClass } from "@/components/feedback";
import { useMutation } from "@/components/use-mutation";
import type { BacklogTask } from "@/lib/types";
import { cn } from "@/lib/utils";
import { assignTaskToBoard, unassignTaskFromBoard } from "../actions";

export function TaskBoard({ task }: { task: BacklogTask }) {
  const { boards, user } = useWorkspace();
  const { run, pending, error } = useMutation(
    "Unable to change this assignment. Check the board and try again."
  );
  const board = task.column?.board;
  if (user.role === "VIEWER") {
    return board ? (
      <Link className="hover:underline" href={"/boards/" + board.id}>
        {board.title}
      </Link>
    ) : (
      <>No board</>
    );
  }

  return (
    <>
      <select
        className={cn(selectClass, "w-full max-w-52 truncate")}
        disabled={pending}
        aria-label={"Board for " + task.title}
        value={board?.id ?? ""}
        onChange={(event) => {
          const id = event.target.value;
          run(async () => {
            if (id) await assignTaskToBoard(task.id, id, task.version);
            else await unassignTaskFromBoard(task.id, task.version);
          });
        }}
      >
        <option value="">No board</option>
        {boards.map((b) => (
          <option key={b.id} value={b.id} disabled={b._count.columns === 0}>
            {b.title}
            {b._count.columns ? "" : " (no columns)"}
          </option>
        ))}
      </select>
      <ErrorMessage>{error}</ErrorMessage>
    </>
  );
}
