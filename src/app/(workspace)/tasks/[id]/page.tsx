import { notFound } from "next/navigation";
import { pageUser } from "@/features/auth/pages";
import { getTaskDetail, getVisibleLabels } from "@/features/tasks/queries";
import { labelScope } from "@/features/tasks/labels";
import { TaskDetail } from "@/features/tasks/components/task-detail";

export default async function TaskPage({ params }: PageProps<"/tasks/[id]">) {
  const { id } = await params;
  await pageUser("/tasks/" + id);
  const [task, labels] = await Promise.all([getTaskDetail(id), getVisibleLabels()]);
  if (!task) notFound();
  const scope = labelScope(task.column?.board, task.adminOnly);
  return (
    <TaskDetail key={id} task={task} labels={labels.filter((label) => label.scope === scope)} />
  );
}
