import { z } from "zod";
import { Priority, TaskStatus } from "@/generated/prisma/enums";
import { titleSchema, idSchema } from "@/lib/validation";

export const prioritySchema = z.enum(Priority);
export const statusSchema = z.enum(TaskStatus);

export const taskSchema = z.strictObject({
  title: titleSchema,
  description: z.string().trim().max(20000).nullable(),
  priority: prioritySchema,
  assigneeId: idSchema.nullable(),
  dueDate: z.iso.date().nullable().optional(),
});
export const backlogSchema = taskSchema.extend({ status: statusSchema });
export const editTaskSchema = taskSchema.partial();
export const editBacklogSchema = backlogSchema.partial();

export type TaskInput = z.infer<typeof taskSchema> & { status?: TaskStatus };
