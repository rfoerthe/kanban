import { notFound } from "next/navigation";
import { pageUser } from "@/features/auth/pages";
import { getTaskDetail } from "@/features/tasks/queries";
import { TaskDetail } from "@/features/tasks/components/task-detail";

export default async function TaskPage({ params }: PageProps<"/tasks/[id]">) {
  const { id } = await params;
  await pageUser("/tasks/" + id);
  const task = await getTaskDetail(id);
  if (!task) notFound();
  return <TaskDetail key={id} task={task} />;
}
