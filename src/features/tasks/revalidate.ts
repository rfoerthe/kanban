import "server-only";
import { after } from "next/server";
import { deliver } from "@/features/integrations/destinations";
import { revalidatePath } from "next/cache";

export function refreshTasks() {
  if (process.env.NODE_ENV !== "test" && process.env.KANBAN_DELIVERIES === "enabled")
    after(async () => {
      await deliver(5);
    });
  revalidatePath("/(workspace)", "layout");
}
