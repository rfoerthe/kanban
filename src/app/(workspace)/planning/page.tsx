import { pageUser } from "@/features/auth/pages";
import { isoDay } from "@/features/reports/metrics";
import { idSchema } from "@/lib/validation";
import { getPlan } from "@/features/planning/queries";
import { Planner } from "@/features/planning/planner";

export default async function PlanningPage({ searchParams }: PageProps<"/planning">) {
  await pageUser("/planning");
  const { month, board, view } = await searchParams;
  const key =
    typeof month === "string" && /^[12]\d{3}-(0[1-9]|1[012])$/.test(month)
      ? month
      : isoDay(new Date()).slice(0, 7);
  return (
    <Planner
      plan={await getPlan(key, idSchema.safeParse(board).data)}
      timeline={view === "timeline"}
    />
  );
}
