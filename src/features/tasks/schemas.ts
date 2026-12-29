import { z } from "zod";
import { Priority, TaskStatus, LabelColor } from "@/generated/prisma/enums";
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
export const editTaskSchema = backlogSchema.partial();

export type TaskInput = z.infer<typeof taskSchema> & { status?: TaskStatus };

export const commentSchema = z.string().trim().min(1).max(5000);
export const labelSchema = z.strictObject({
  name: z
    .string()
    .max(256)
    .normalize("NFKC")
    .trim()
    .overwrite((value) => value.replace(/\s+/g, " "))
    .min(1)
    .max(32),
  color: z.enum(LabelColor),
});
export type LabelInput = z.infer<typeof labelSchema>;
