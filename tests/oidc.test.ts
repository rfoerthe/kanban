import { it, expect, vi, afterEach } from "vitest";
import { generateKeyPairSync, sign } from "node:crypto";
import { getSession, clearSession } from "@/features/auth/session";
import { prisma } from "@/lib/db/client";
import { begin, configuredProviders, finish } from "@/features/auth/oidc";
import { unlinkSso } from "@/features/auth/oidc-actions";
import { user, signIn } from "./fixtures";
import { jar } from "./setup";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

// An isolated OIDC provider. No discovery, keys or tokens are fetched over the network.
function localProvider() {
  const issuer = "https://accounts.google.com";
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  vi.stubEnv("KANBAN_ORIGIN", "https://board.example");
  vi.stubEnv("GOOGLE_CLIENT_ID", "fixture-client");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "fixture-secret");
  const claims = { nonce: "", sub: "stable-reference", email: "account@example.com" };
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      if (url === issuer + "/.well-known/openid-configuration")
        return Response.json({
          issuer,
          authorization_endpoint: issuer + "/authorize",
          token_endpoint: issuer + "/tokens",
          jwks_uri: issuer + "/keys",
          response_types_supported: ["code"],
          id_token_signing_alg_values_supported: ["RS256"],
          subject_types_supported: ["public"],
        });
      if (url === issuer + "/keys")
        return Response.json({
          keys: [
            { ...publicKey.export({ format: "jwk" }), use: "sig", kid: "example", alg: "RS256" },
          ],
        });
      if (url === issuer + "/tokens") {
        expect(new URLSearchParams(String(init?.body)).get("code_verifier")).toBeTruthy();
        const time = Math.floor(Date.now() / 1000);
        const payload =
          encode({ alg: "RS256", typ: "JWT", kid: "example" }) +
          "." +
          encode({ ...claims, aud: "fixture-client", iss: issuer, exp: time + 600, iat: time });
        const jwt =
          payload + "." + sign("sha256", Buffer.from(payload), privateKey).toString("base64url");
        return Response.json({
          access_token: "test-only",
          id_token: jwt,
          token_type: "Bearer",
          expires_in: 3600,
        });
      }
      throw new Error("Unexpected request");
    })
  );
  async function authorize(link: boolean) {
    const url = new URL(await begin("google", link, "/dashboard"));
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("redirect_uri")).toBe("https://board.example/api/oidc/callback");
    claims.nonce = url.searchParams.get("nonce")!;
    return "?code=local&state=" + url.searchParams.get("state");
  }
  return { claims, authorize };
}

it("links a verified identity and authenticates only the matching issuer and subject", async () => {
  const provider = localProvider();
  const account = await user("existing");
  await signIn(account);
  expect(await finish(await provider.authorize(true))).toBe("/settings");
  await clearSession();
  const login = await provider.authorize(false);
  expect(await finish(login)).toBe("/dashboard");
  expect((await getSession())?.id).toBe(account.id);
  await expect(finish(login)).rejects.toThrow();
  await clearSession();
  provider.claims.sub = "another-identity";
  await expect(finish(await provider.authorize(false))).rejects.toThrow();
  expect(await getSession()).toBeNull();
  await signIn(account);
  await unlinkSso("google");
  expect(await prisma.identity.count()).toBe(0);
});

it("fails closed for missing credentials, a changed session, state or nonce", async () => {
  vi.stubEnv("KANBAN_ORIGIN", undefined);
  expect(configuredProviders()).toEqual([]);
  const p = localProvider();
  await signIn(await user("tester"));
  const connect = await p.authorize(true);
  await clearSession();
  await expect(finish(connect)).rejects.toThrow("Wrong session");
  await p.authorize(false);
  await expect(finish("?state=bad")).rejects.toThrow("State mismatch");
  const login = await p.authorize(false);
  p.claims.nonce = "different";
  await expect(finish(login)).rejects.toThrow();
  expect(await getSession()).toBeNull();
  await p.authorize(false);
  jar.set("kanban_oidc", jar.get("kanban_oidc")! + "x");
  await expect(finish(login)).rejects.toThrow();
});
