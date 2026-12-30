import type { Config } from "@libsql/client";

// A hosted database whose address contains neither credentials nor options.
export function isRemote(url: string) {
  const target = URL.parse(url);
  return (
    !!target?.hostname &&
    ["libsql:", "https:", "wss:"].includes(target.protocol) &&
    !target.username &&
    !target.password &&
    !target.search &&
    !target.hash
  );
}

export function migrationConfig(
  env: Record<string, string | undefined>,
  vercelBuild: boolean
): Config | null {
  if (vercelBuild) {
    const { VERCEL, VERCEL_ENV, VERCEL_TARGET_ENV } = env;
    // Custom environments also report VERCEL_ENV=preview.
    if (
      (VERCEL_ENV === "preview" || VERCEL_ENV === "development") &&
      VERCEL_TARGET_ENV !== "production"
    ) return null;
    if (
      VERCEL !== "1" ||
      VERCEL_ENV !== "production" ||
      (VERCEL_TARGET_ENV !== undefined && VERCEL_TARGET_ENV !== "production")
    ) {
      throw new Error(
        "Cannot identify the deployment target. Check Vercel system environment variables."
      );
    }
  }

  const { TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: authToken } = env;
  if (!url?.trim()) throw new Error("Set TURSO_DATABASE_URL before migrating.");

  if (vercelBuild) {
    // A file: database would be discarded when Vercel removes the build container.
    if (!isRemote(url)) {
      throw new Error("Use a remote TURSO_DATABASE_URL without credentials or query parameters.");
    }
    if (!authToken?.trim()) throw new Error("Set TURSO_AUTH_TOKEN for Vercel Production.");
  }
  return { url, authToken };
}
