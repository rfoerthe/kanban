import { z } from "zod";
import { roleSchema, usernameSchema, passwordSchema } from "../auth/schemas";

const name = z.string().trim().min(1).max(100);
const otherUserSchema = z.strictObject({
  firstName: name, lastName: name, username: usernameSchema, role: roleSchema,
});
export const createUserSchema = otherUserSchema.extend({ password: passwordSchema });
export const editUserSchema = otherUserSchema.partial().refine((data) => Object.keys(data).length > 0);
