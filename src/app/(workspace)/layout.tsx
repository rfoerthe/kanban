import { getSession } from "@/features/auth/session";
import { getBoardSummaries } from "@/features/boards/queries";
import { Workspace } from "@/components/workspace";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const user = await getSession();
  // Each page verifies access independently and preserves its own login destination.
  if (!user) return children;
  const boards = await getBoardSummaries();
  return (
    <Workspace key={user.id} user={user} boards={boards}>
      {children}
    </Workspace>
  );
}
