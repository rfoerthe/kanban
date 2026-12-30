import { pageUser } from "@/features/auth/pages";
import { overview } from "@/features/collaboration/queries";
import { Dashboard } from "@/features/collaboration/workspace-views";
export default async function DashboardPage() {
  await pageUser("/dashboard");
  return <Dashboard data={await overview()} />;
}
