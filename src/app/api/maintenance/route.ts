import { timingSafeEqual } from "node:crypto";
import { maintain } from "@/features/automation/jobs";
import { deliver } from "@/features/integrations/destinations";
import { privateJson } from "@/lib/http";

export const maxDuration = 120;
async function processJobs(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return new Response(null, { status: 503 });
  const expected = Buffer.from("Bearer " + secret);
  const supplied = Buffer.from(request.headers.get("authorization") ?? "");
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected))
    return new Response(null, { status: 401 });
  const maintenance = await maintain();
  const outbound = process.env.KANBAN_DELIVERIES === "enabled" ? await deliver(10) : null;
  return privateJson({ maintenance, outbound });
}
export { processJobs as GET, processJobs as POST };
