import { z } from "zod";
import { UserRole, Priority, TaskStatus, ColumnCategory } from "@/generated/prisma/enums";

export const idSchema = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
export const titleSchema = z.string().trim().min(1).max(200);
export const positionSchema = z.int().min(0).max(2_147_483_647);
export const roleSchema = z.enum(UserRole);
export const prioritySchema = z.enum(Priority);
export const statusSchema = z.enum(TaskStatus);
export const categorySchema = z.enum(ColumnCategory);
export const versionSchema = z.int().positive().max(2_147_483_647);
const name = z.string().trim().min(1).max(100);
export const usernameSchema = z.string().trim().min(1).max(128);
export const passwordSchema = z.string().min(15, "Use at least 15 characters").max(256);
export const credentialsSchema = z.strictObject({
  username: usernameSchema,
  // Previously issued passwords must continue to work until changed.
  password: z.string().min(1).max(1024),
});
const otherUserSchema = z.strictObject({
  firstName: name, lastName: name, username: usernameSchema, role: roleSchema,
});
export const createUserSchema = otherUserSchema.extend({ password: passwordSchema });
export const editUserSchema = otherUserSchema.partial().refine((data) => Object.keys(data).length > 0);

export const taskSchema = z.strictObject({
  title: titleSchema,
  description: z.string().trim().max(20000).nullable(),
  priority: prioritySchema,
  assigneeId: idSchema.nullable(),
});
export const backlogSchema = taskSchema.extend({ status: statusSchema });
export const editTaskSchema = taskSchema.partial();
export const editBacklogSchema = backlogSchema.partial();
