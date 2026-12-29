import "server-only";
import { revalidatePath } from "next/cache";

export function refreshTasks() {
  revalidatePath("/tasks");
  revalidatePath("/(workspace)/tasks/[id]", "page");
  revalidatePath("/(workspace)/boards/[id]", "page");
}
