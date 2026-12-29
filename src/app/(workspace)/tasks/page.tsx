import { pageUser } from "@/features/auth/pages";
import { parseFilters } from "@/features/tasks/filters";
import { getTaskPage } from "@/features/tasks/queries";
import { TasksView } from "@/features/tasks/components/tasks-view";

export default async function TasksPage({ searchParams }: PageProps<"/tasks">) {
  await pageUser("/tasks");
  const filters = parseFilters(await searchParams);
  const result = await getTaskPage(filters);
  return <TasksView result={result} filters={filters} />;
}
