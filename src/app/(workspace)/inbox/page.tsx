import { pageUser } from "@/features/auth/pages";
import { inbox } from "@/features/collaboration/queries";
import { InboxView } from "@/features/collaboration/workspace-views";
export default async function InboxPage() {
  await pageUser("/inbox");
  return <InboxView data={await inbox()} />;
}
