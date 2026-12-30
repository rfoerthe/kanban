import { z } from "zod";
import { idSchema } from "@/lib/validation";
import { prioritySchema, labelSchema } from "@/features/tasks/schemas";
export const ruleSchema = z
  .strictObject({
    trigger: z.enum(["CREATED", "MOVED", "COMPLETED", "BLOCKED"]),
    columnId: idSchema.nullable(),
    priority: prioritySchema.nullable(),
    action: z.enum(["PRIORITY", "LABEL", "ASSIGN", "DUE"]),
    value: z.string().trim().min(1).max(128),
  })
  .refine((r) => {
    if (r.action === "ASSIGN") return idSchema.safeParse(r.value).success;
    if (r.action === "PRIORITY") return prioritySchema.safeParse(r.value).success;
    if (r.action === "LABEL")
      return labelSchema.safeParse({ name: r.value, color: "BLUE" }).success;
    return /^\d{1,4}$/.test(r.value);
  });
export type Rule = z.infer<typeof ruleSchema>;
