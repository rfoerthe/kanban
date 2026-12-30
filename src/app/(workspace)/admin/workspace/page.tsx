import { notFound } from "next/navigation";
import { pageUser } from "@/features/auth/pages";
import { administration } from "@/features/admin/queries";
import { AdminWorkspace } from "@/features/admin/admin-workspace";
import { z } from "zod";

export default async function WorkspaceAdminPage({ searchParams }: PageProps<"/admin/workspace">) {
  const actor = await pageUser("/admin/workspace");
  if (actor.role !== "ADMIN") notFound();
  const page = z.coerce
    .number()
    .int()
    .min(1)
    .max(100000)
    .catch(1)
    .parse((await searchParams).page);
  return <AdminWorkspace data={await administration(page)} />;
}
