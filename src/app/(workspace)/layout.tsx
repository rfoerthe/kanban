import { getSession } from "@/features/auth/session";
import { getBoardSummaries } from "@/features/boards/queries";
import { revision, unreadCount } from "@/features/collaboration/live";
import { LiveUpdates } from "@/features/collaboration/live-updates";
import { SearchShortcut } from "@/features/collaboration/workspace-views";
import { Workspace } from "@/components/workspace";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const user = await getSession();
  // Each page verifies access independently and preserves its own login destination.
  if (!user) return children;
  const boards = await getBoardSummaries();
  const [stamp, unread] = await Promise.all([
    revision(
      user,
      boards.map((b) => b.id)
    ),
    unreadCount(user),
  ]);
  return (
    <Workspace unread={unread} now={Date.now()} key={user.id} user={user} boards={boards}>
      <SearchShortcut />
      <LiveUpdates revision={stamp} />
      {children}
    </Workspace>
  );
}
