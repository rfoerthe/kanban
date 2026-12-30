import { configuredProviders } from "@/features/auth/oidc";
import { prisma } from "@/lib/db/client";
import { pageUser } from "@/features/auth/pages";
import { Settings } from "@/features/users/components/settings";

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const user = await pageUser("/settings");
  const ids = await prisma.identity.findMany({
    where: { userId: user.id },
    select: { issuer: true },
  });
  const providers = configuredProviders().map(({ key, label, issuer }) => ({
    key,
    label,
    linked: ids.some((id) => id.issuer === issuer),
  }));
  return (
    <Settings user={user} providers={providers} failed={(await searchParams).sso === "error"} />
  );
}
