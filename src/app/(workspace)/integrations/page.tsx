import { pageUser } from "@/features/auth/pages";
import { prisma } from "@/lib/db/client";
import { connections } from "@/features/integrations/destinations";
import { Integrations } from "@/features/integrations/integrations";

export default async function IntegrationsPage() {
  const user = await pageUser("/integrations");
  const tokens = await prisma.apiToken.findMany({
    where: { userId: user.id },
    select: { id: true, title: true, writable: true, calendarOnly: true, expiresAt: true },
    orderBy: { createdAt: "desc" },
  });
  const admin = user.role === "ADMIN";
  const endpoints = admin
    ? await prisma.integration.findMany({
        include: { _count: { select: { deliveries: { where: { sentAt: null } } } } },
      })
    : [];
  return (
    <Integrations
      tokens={tokens}
      targets={admin ? connections() : []}
      endpoints={endpoints}
      sending={process.env.KANBAN_DELIVERIES === "enabled"}
    />
  );
}
