import { notFound } from "next/navigation";
import { pageUser } from "@/features/auth/pages";
import { report, rangeSchema } from "@/features/reports/queries";
import { Analytics } from "@/features/reports/analytics";
export default async function AnalyticsPage({ searchParams }: PageProps<"/analytics">) {
  const user = await pageUser("/analytics");
  const { board, days } = await searchParams;
  const query = rangeSchema.safeParse({ board: board || undefined, days });
  if (!query.success) notFound();
  const data = await report(user, query.data);
  if (!data) notFound();
  return <Analytics data={data} />;
}
