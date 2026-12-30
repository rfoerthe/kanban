import { z } from "zod";
import { idSchema, titleSchema } from "@/lib/validation";
import { prioritySchema } from "./schemas";

export const customFields = z
  .array(
    z.strictObject({ name: z.string().trim().min(1).max(64), value: z.string().trim().max(500) })
  )
  .max(30);
export const detailsSchema = z.strictObject({
  plannedAt: z.iso.date().nullable(),
  estimate: z.int().min(1).max(1000000).nullable(),
  fields: customFields,
  project: z.string().trim().max(80).nullable(),
  repeatDays: z.int().min(1).max(3650).nullable(),
  repeatAt: z.iso.date().nullable(),
  template: z.boolean(),
});
export const taskToolSchema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("block"),
    reason: z.string().trim().min(1).max(500).nullable(),
  }),
  z.strictObject({ type: z.literal("start"), active: z.boolean() }),
  z.strictObject({ type: z.literal("check-add"), title: titleSchema }),
  z.strictObject({ type: z.literal("check"), id: idSchema, done: z.boolean() }),
  z.strictObject({ type: z.literal("check-remove"), id: idSchema }),
  z.strictObject({ type: z.literal("file-remove"), id: idSchema }),
  z.strictObject({
    type: z.literal("time"),
    minutes: z.int().min(1).max(1440),
    note: z.string().trim().max(500),
  }),
  z.strictObject({ type: z.literal("time-remove"), id: idSchema }),
  z.strictObject({
    type: z.literal("link"),
    kind: z.enum(["PARENT", "DEPENDS"]),
    targetId: idSchema,
    remove: z.boolean(),
  }),
  z.strictObject({ type: z.literal("assign"), userId: idSchema, remove: z.boolean() }),
  z.strictObject({ type: z.literal("details"), data: detailsSchema }),
  z.strictObject({ type: z.literal("backlog"), direction: z.enum(["up", "down"]) }),
]);
export type TaskTool = z.infer<typeof taskToolSchema>;
export const bulkSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("priority"), priority: prioritySchema }),
  z.strictObject({ type: z.literal("mine") }),
  z.strictObject({ type: z.literal("archive") }),
]);
export type BulkTool = z.infer<typeof bulkSchema>;
