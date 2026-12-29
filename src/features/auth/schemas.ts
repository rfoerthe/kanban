import { z } from "zod";
import { UserRole } from "@/generated/prisma/enums";

export const roleSchema = z.enum(UserRole);
export const usernameSchema = z.string().trim().min(1).max(128);
export const passwordSchema = z.string().min(15, "Use at least 15 characters").max(256);
export const credentialsSchema = z.strictObject({
  username: usernameSchema,
  // Previously issued passwords must continue to work until changed.
  password: z.string().min(1).max(1024),
});
