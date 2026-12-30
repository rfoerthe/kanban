import { currentHash, userFields } from "@/features/auth/session";
import { prisma } from "@/lib/db/client";
import { revision } from "@/features/collaboration/live";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(request: Request) {
  const tokenHash = (await currentHash()) ?? "";
  if (!tokenHash) return new Response(null, { status: 401 });
  const encoder = new TextEncoder();
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    stopped = true;
    clearTimeout(timer);
  };
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const start = Date.now();
      let last = "";
      async function pull() {
        if (stopped || request.signal.aborted) return;
        try {
          const session = await prisma.session.findUnique({
            where: { tokenHash, revokedAt: null, expiresAt: { gt: new Date() } },
            select: { user: { select: userFields } },
          });
          const value = session ? await revision(session.user) : "expired";
          if (stopped || request.signal.aborted) return;
          controller.enqueue(
            encoder.encode(
              value !== last ? "retry: 1200\ndata: " + value + "\n\n" : ": heartbeat\n\n"
            )
          );
          last = value;
          if (!session || Date.now() - start > 22000) {
            stop();
            controller.close();
            return;
          }
          timer = setTimeout(() => void pull(), 2000);
        } catch {
          if (!stopped) {
            stop();
            controller.close();
          }
        }
      }
      request.signal.addEventListener("abort", stop, { once: true });
      void pull();
    },
    cancel: stop,
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "private, no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
