import { z } from "zod";
import { BoardRole, BoardVisibility, ColumnCategory } from "@/generated/prisma/enums";
import { idSchema, titleSchema, versionSchema } from "@/lib/validation";

const limit = z.int().min(1).max(10000).nullable();
const policy = z.string().trim().max(2000).nullable();
export const groupSchema = z.strictObject({
  title: titleSchema,
  limit: z.int().min(1).max(10000),
  hard: z.boolean(),
  columns: z
    .array(idSchema)
    .min(1)
    .max(200)
    .refine((ids) => new Set(ids).size === ids.length),
});
export const groupsSchema = z.array(groupSchema).max(30);
export type CapacityGroup = z.infer<typeof groupSchema>;
export const flowSchema = z.strictObject({
  wipLimit: limit,
  hardLimit: z.boolean(),
  sleDays: limit,
  slePercent: z.int().min(1).max(100),
  archiveDays: limit,
  definitionOfDone: policy,
  wipGroups: groupsSchema.optional(),
});
export const policySchema = z.strictObject({
  wipLimit: limit,
  hardLimit: z.boolean(),
  entryPolicy: policy,
  exitPolicy: policy,
  waiting: z.boolean(),
  requireReady: z.boolean(),
  allowedFrom: z.array(idSchema).max(200),
});
export type Policy = z.infer<typeof policySchema>;
export type BoardFlow = z.infer<typeof flowSchema>;
export const columnSchema = policySchema.partial().extend({
  title: titleSchema,
  category: z.enum(ColumnCategory),
});

export const visibilitySchema = z.enum(BoardVisibility);
export const accessSchema = z.strictObject({
  visibility: visibilitySchema,
  version: versionSchema,
  members: z
    .array(z.strictObject({ userId: idSchema, role: z.enum(BoardRole) }))
    .refine(
      (rows) => new Set(rows.map((row) => row.userId)).size === rows.length,
      "Duplicate member"
    ),
});

export type AccessInput = z.infer<typeof accessSchema>;
