import { notFound } from "next/navigation";
import { pageUser } from "@/features/auth/pages";
import { getUsers } from "@/features/users/queries";
import { UserManagement } from "@/features/users/components/user-management";

export default async function UsersPage() {
  const current = await pageUser("/admin/users");
  if (current.role !== "ADMIN") notFound();
  return <UserManagement users={await getUsers()} />;
}
