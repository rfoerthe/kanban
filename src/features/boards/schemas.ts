import { z } from "zod";
import { BoardRole, BoardVisibility, ColumnCategory } from "@/generated/prisma/enums";
import { idSchema, titleSchema, versionSchema } from "@/lib/validation";

export const columnSchema = z.strictObject({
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
