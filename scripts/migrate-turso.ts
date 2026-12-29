import { createClient, LibsqlBatchError, LibsqlError } from "@libsql/client";
import { migrationConfig } from "./migration-config";
import { migrate } from "./migrations";

const vercelBuild = process.argv.includes("--vercel");

async function main() {
  if (!vercelBuild) await import("dotenv/config");
  const config = migrationConfig(process.env, vercelBuild);
  if (!config) {
    console.log("Skipping database migrations for Vercel %s.", process.env.VERCEL_ENV);
    return;
  }

  const client = createClient(config);
  try {
    const applied = await migrate(client);
    console.log("Database up to date. Applied %d migration(s).", applied.length);
  } finally {
    client.close();
  }
}

// Avoid printing driver request details or nested errors in shared Vercel logs.
function buildError(error: unknown) {
  if (error instanceof LibsqlBatchError) {
    return `${error.code} at migration batch statement ${error.statementIndex + 1}`;
  }
  if (error instanceof LibsqlError) return error.code;
  return error instanceof Error ? error.message : "Unknown error";
}

main().catch((error: unknown) => {
  console.error("Migration failed:", vercelBuild ? buildError(error) : error);
  process.exitCode = 1;
});
