import { z } from "zod";
import { ColumnCategory } from "@/generated/prisma/enums";
import { titleSchema } from "@/lib/validation";

export const columnSchema = z.strictObject({
  title: titleSchema,
  category: z.enum(ColumnCategory),
});
