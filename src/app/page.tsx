import { getBoards } from "@/features/boards/queries";
import { BoardShell } from "@/features/boards/components/board-shell";
import type { BoardWithColumns } from "@/lib/types";

export default async function Home() {
  let boards: BoardWithColumns[];
  try {
    boards = await getBoards();
  } catch {
    boards = [];
  }
  

  return <BoardShell initialBoards={boards} />;
}
