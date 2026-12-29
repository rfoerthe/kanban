"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Loader2 } from "lucide-react";
import { getTaskHistory } from "@/lib/actions";
import type { TaskHistoryEntry } from "@/lib/types";

interface TaskHistoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  taskId: string;
}

function formatDate(date: Date) {
  return new Date(date).toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatChangeType(entry: TaskHistoryEntry) {
  if (entry.changeType === "Priority changed" && entry.detail) {
    return `${entry.changeType} (${entry.detail})`;
  }
  return entry.changeType;
}

export function TaskHistoryDialog({
  open,
  onOpenChange,
  taskId,
}: TaskHistoryDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>Change History</DialogTitle>
        </DialogHeader>
        {open && <History key={taskId} taskId={taskId} />}
        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  );
}

function History({ taskId }: { taskId: string }) {
  const [history, setHistory] = useState<TaskHistoryEntry[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    getTaskHistory(taskId)
      .then((entries) => { if (current) setHistory(entries); })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [taskId]);

  if (failed) return <p role="alert">Could not load history.</p>;
  return (
    <>
        {!history ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : history.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No history entries yet.
          </p>
        ) : (
          <div className="max-h-[400px] overflow-y-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="pb-2 pr-4 font-medium">Date</th>
                  <th className="pb-2 pr-4 font-medium">Change</th>
                  <th className="pb-2 font-medium">User</th>
                </tr>
              </thead>
              <tbody>
                {history.map((entry) => (
                  <tr key={entry.id} className="border-b last:border-0">
                    <td className="py-2 pr-4 whitespace-nowrap text-muted-foreground">
                      {formatDate(entry.createdAt)}
                    </td>
                    <td className="py-2 pr-4">
                      {formatChangeType(entry)}
                    </td>
                    <td className="py-2">{entry.username}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

    </>
  );
}
