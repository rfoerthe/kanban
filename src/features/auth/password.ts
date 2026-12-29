import { pbkdf2, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(pbkdf2);
const iterations = 220_000;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const digest = await derive(password, salt, iterations, 64, "sha512");
  return ["pbkdf2-sha512", iterations, salt.toString("hex"), digest.toString("hex")].join("$");
}

export async function verifyPassword(password: string, encoded: string) {
  const legacy = /^([a-f0-9]{32}):([a-f0-9]{128})$/.exec(encoded);
  const current = /^pbkdf2-sha512\$220000\$([a-f0-9]{32})\$([a-f0-9]{128})$/.exec(encoded);
  const match = legacy ?? current;
  // Do the expensive work even for unknown accounts and malformed records.
  const salt = match ? Buffer.from(match[1], "hex") : Buffer.alloc(16);
  const digest = await derive(password, salt, legacy ? 100_000 : iterations, 64, "sha512");
  return !!match && timingSafeEqual(digest, Buffer.from(match[2], "hex"));
}
