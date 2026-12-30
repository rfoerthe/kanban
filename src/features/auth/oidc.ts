import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import * as oidc from "openid-client";
import { appOrigin } from "./origin";
import { currentHash, getSession, issueSession, setSessionCookie } from "./session";
import { safeDestination } from "./pages";
import { prisma } from "@/lib/db/client";
import { audit } from "@/features/boards/management";

const cookieName = "kanban_oidc";
const keySchema = z.enum(["google", "entra"]);
export type Provider = z.infer<typeof keySchema>;
const flowSchema = z.strictObject({
  provider: keySchema,
  expires: z.number(),
  state: z.string(),
  nonce: z.string(),
  verifier: z.string(),
  link: z.string().nullable(),
  next: z.string(),
});

function credentials(provider: Provider) {
  const origin = appOrigin();
  if (!origin) return;
  const env = process.env;
  const google = provider === "google";
  const clientId = google ? env.GOOGLE_CLIENT_ID : env.ENTRA_CLIENT_ID;
  const secret = google ? env.GOOGLE_CLIENT_SECRET : env.ENTRA_CLIENT_SECRET;
  if (!clientId || !secret) return;
  if (!google && !z.uuid().safeParse(env.ENTRA_TENANT_ID).success) return;
  const issuer = google
    ? "https://accounts.google.com"
    : "https://login.microsoftonline.com/" + env.ENTRA_TENANT_ID!.toLowerCase() + "/v2.0";
  return { clientId, secret, issuer, redirect: origin + "/api/oidc/callback" };
}

export function configuredProviders() {
  return keySchema.options.flatMap((key) => {
    const config = credentials(key);
    return config
      ? [{ key, issuer: config.issuer, label: key === "google" ? "Google" : "Microsoft Entra ID" }]
      : [];
  });
}
async function configure(provider: Provider) {
  const settings = credentials(provider);
  if (!settings) throw new Error("Missing provider");
  const client = await oidc.discovery(
    new URL(settings.issuer),
    settings.clientId,
    settings.secret,
    undefined,
    { timeout: 10 }
  );
  oidc.enableNonRepudiationChecks(client);
  return { ...settings, client };
}

function signature(text: string, secret: string) {
  return createHmac("sha256", secret).update("kanban-oidc-v1.").update(text).digest("base64url");
}

export async function begin(provider: Provider, link: boolean, next: string) {
  const key = keySchema.parse(provider);
  const account = await getSession();
  if ((link && !account) || (!link && account)) throw new Error("Invalid sign-in state");
  const { client, secret, redirect } = await configure(key);
  const verifier = oidc.randomPKCECodeVerifier();
  const flow = {
    provider: key,
    state: oidc.randomState(),
    nonce: oidc.randomNonce(),
    verifier,
    expires: Date.now() + 600000,
    link: link ? await currentHash() : null,
    next: safeDestination(next).slice(0, 512),
  };
  if (link && !flow.link) throw new Error("Session expired");
  const encoded = Buffer.from(JSON.stringify(flow)).toString("base64url");
  (await cookies()).set(cookieName, encoded + "." + signature(encoded, secret), {
    httpOnly: true,
    sameSite: "lax",
    secure: redirect.startsWith("https:"),
    path: "/api/oidc",
    maxAge: 600,
  });
  return oidc.buildAuthorizationUrl(client, {
    redirect_uri: redirect,
    response_type: "code",
    scope: "openid profile",
    state: flow.state,
    nonce: flow.nonce,
    code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
    code_challenge_method: "S256",
    prompt: "select_account",
  }).href;
}

export async function finish(query: string) {
  const jar = await cookies();
  const parts = jar.get(cookieName)?.value.split(".");
  jar.set(cookieName, "", { maxAge: 0, path: "/api/oidc", httpOnly: true });
  if (parts?.length !== 2) throw new Error("Missing state");
  const [body, mac] = parts;
  const flow = flowSchema.parse(JSON.parse(Buffer.from(body, "base64url").toString("utf8")));
  const settings = credentials(flow.provider);
  if (!settings || flow.expires < Date.now()) throw new Error("Expired flow");
  const expected = Buffer.from(signature(body, settings.secret));
  if (expected.length !== Buffer.byteLength(mac) || !timingSafeEqual(expected, Buffer.from(mac)))
    throw new Error("Invalid state");
  const current = await getSession();
  if (flow.link ? !current || flow.link !== (await currentHash()) : !!current)
    throw new Error("Wrong session");
  const url = new URL(settings.redirect);
  url.search = query;
  if (url.searchParams.get("state") !== flow.state) throw new Error("State mismatch");
  const { client, issuer } = await configure(flow.provider);
  const result = await oidc.authorizationCodeGrant(client, url, {
    expectedState: flow.state,
    expectedNonce: flow.nonce,
    pkceCodeVerifier: flow.verifier,
    idTokenExpected: true,
  });
  const claims = result.claims();
  if (!claims?.sub || claims.iss !== issuer) throw new Error("Invalid identity");
  const identity = { issuer, subject: claims.sub };
  if (flow.link && current) {
    await prisma.$transaction(async (tx) => {
      await tx.session.findUniqueOrThrow({
        where: {
          tokenHash: flow.link!,
          userId: current.id,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
      });
      await tx.identity.create({ data: { ...identity, userId: current.id } });
      await audit(current, "SSO_CONNECTED", flow.provider, tx);
    });
    return "/settings";
  }
  const token = await prisma.$transaction(async (tx) => {
    const binding = await tx.identity.findUniqueOrThrow({
      where: { issuer_subject: identity },
      select: { user: { select: { id: true, username: true } } },
    });
    await audit(binding.user, "SSO_SIGN_IN", flow.provider, tx);
    return issueSession(tx, binding.user.id);
  });
  await setSessionCookie(token);
  return safeDestination(flow.next);
}
