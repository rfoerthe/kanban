"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuth } from "./session";
import { begin, configuredProviders, type Provider } from "./oidc";
import { audit } from "@/features/boards/management";
import { prisma } from "@/lib/db/client";

export async function startSso(provider: Provider, link: boolean, next: string) {
  let path: string;
  try {
    path = await begin(provider, z.boolean().parse(link), z.string().max(2048).parse(next));
  } catch {
    path = link ? "/settings?sso=error" : "/login?sso=error";
  }
  redirect(path);
}

export async function unlinkSso(provider: Provider) {
  const actor = await requireAuth();
  const config = configuredProviders().find((p) => p.key === provider);
  if (!config) throw new Error("Unknown provider");
  await prisma.$transaction(async (tx) => {
    await tx.identity.deleteMany({ where: { userId: actor.id, issuer: config.issuer } });
    await audit(actor, "SSO_DISCONNECTED", provider, tx);
  });
  revalidatePath("/settings");
}
