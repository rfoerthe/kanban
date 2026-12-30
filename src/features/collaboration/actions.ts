"use server";
import { revalidatePath } from "next/cache";
import { requireAuth } from "@/features/auth/session";
import { idSchema } from "@/lib/validation";
import { prisma } from "@/lib/db/client";
import { visibleTasks } from "@/features/boards/access";

export async function markRead(id?: string) {
  const user = await requireAuth();
  await prisma.notice.updateMany({
    where: {
      id: idSchema.optional().parse(id),
      userId: user.id,
      readAt: null,
      task: visibleTasks(user),
    },
    data: { readAt: new Date() },
  });
  revalidatePath("/(workspace)", "layout");
}
