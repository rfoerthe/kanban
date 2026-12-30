import { pageUser } from "@/features/auth/pages";
import { parseFilters, taskPageUrl } from "@/features/tasks/filters";
import { getTaskPage, getVisibleLabels } from "@/features/tasks/queries";
import { TasksView } from "@/features/tasks/components/tasks-view";

export default async function TasksPage({ searchParams }: PageProps<"/tasks">) {
  const filters = parseFilters(await searchParams);
  await pageUser(taskPageUrl(filters, filters.page));
  const [result, labels] = await Promise.all([getTaskPage(filters), getVisibleLabels()]);
  return (
    <TasksView
      key={taskPageUrl(filters, result.page)}
      result={result}
      filters={filters}
      labels={labels}
    />
  );
}
