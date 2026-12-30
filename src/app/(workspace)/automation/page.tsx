import { notFound } from "next/navigation";
import { getBoardSummaries } from "@/features/boards/queries";
import { pageUser } from "@/features/auth/pages";
import { rulesFor } from "@/features/automation/queries";
import { RulesView } from "@/features/automation/rules-view";

export default async function AutomationPage({ searchParams }: PageProps<"/automation">) {
  const user = await pageUser("/automation");
  const boards = (await getBoardSummaries()).filter((b) => b.canManage);
  const { board } = await searchParams;
  const id = board || boards[0]?.id;
  if ((id && !boards.some((b) => b.id === id)) || (!id && user.role !== "ADMIN")) notFound();
  const rules = typeof id === "string" ? await rulesFor(id) : null;
  return <RulesView key={String(id)} data={rules} />;
}
