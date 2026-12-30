"use server";
import { cookies } from "next/headers";
import { z } from "zod";

export async function chooseLanguage(language: string) {
  (await cookies()).set("kanban_language", z.enum(["de", "en"]).parse(language), {
    path: "/",
    maxAge: 365 * 86400,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
}
