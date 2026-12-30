import { getSession } from "@/features/auth/session";
import { Join } from "@/features/admin/join";
export default async function InvitationPage() {
  const user = await getSession();
  return <Join username={user?.username} />;
}
