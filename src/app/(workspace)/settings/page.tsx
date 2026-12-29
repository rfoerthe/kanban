import { pageUser } from "@/features/auth/pages";
import { Settings } from "@/features/users/components/settings";

export default async function SettingsPage() {
  const user = await pageUser("/settings");
  return <Settings user={user} />;
}
