import "dotenv/config";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "../src/features/auth/password";
import { passwordSchema, usernameSchema } from "../src/features/auth/schemas";

// Explicit one-time bootstrap for a new installation. Never reset an account.
async function main() {
  const url = process.env.TURSO_DATABASE_URL;
  if (!url) throw new Error("Set TURSO_DATABASE_URL first.");
  const username = usernameSchema.parse(process.env.ADMIN_USERNAME ?? "admin");
  const passwordHash = await hashPassword(passwordSchema.parse(process.env.ADMIN_PASSWORD));
  const adapter = new PrismaLibSql({ url, authToken: process.env.TURSO_AUTH_TOKEN });
  const db = new PrismaClient({ adapter });
  try {
    await db.$transaction(async (tx) => {
      if (await tx.user.count()) throw new Error("Bootstrap requires an empty user table.");
      await tx.user.create({
        data: { username, passwordHash, role: "ADMIN", firstName: "Kanban", lastName: "Admin" },
      });
    });
    console.log("Created the initial administrator.");
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
