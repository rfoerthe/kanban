import "dotenv/config";
import { createClient } from "@libsql/client";
import { migrate } from "./migrations";

async function main() {
  const url = process.env.TURSO_DATABASE_URL;
  if (!url) throw new Error("Set TURSO_DATABASE_URL before migrating.");
  const client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
  try {
    const applied = await migrate(client);
    console.log("Database up to date. Applied %d migration(s).", applied.length);
  } finally {
    client.close();
  }
}

main().catch((error) => {
  console.error("Migration failed", error);
  process.exitCode = 1;
});
