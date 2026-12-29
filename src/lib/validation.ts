import { z } from "zod";

export const idSchema = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
export const titleSchema = z.string().trim().min(1).max(200);
export const positionSchema = z.int().min(0).max(2_147_483_647);
export const versionSchema = z.int().positive().max(2_147_483_647);
