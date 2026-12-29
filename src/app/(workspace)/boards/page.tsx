import { pageUser } from "@/features/auth/pages";
import { BoardList } from "@/features/boards/components/board-list";

export default async function BoardsPage() {
  await pageUser("/boards");
  return <BoardList />;
}
