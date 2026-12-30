import { getSession } from "@/features/auth/session";
import { visibleTasks } from "@/features/boards/access";
import { prisma } from "@/lib/db/client";
import { idSchema } from "@/lib/validation";

export async function GET(request: Request, context: RouteContext<"/api/files/[id]">) {
  const user = await getSession();
  const { id } = await context.params;
  if (!user || !idSchema.safeParse(id).success) return new Response(null, { status: 404 });
  const file = await prisma.attachment.findFirst({ where: { id, task: visibleTasks(user) } });
  if (!file) return new Response(null, { status: 404 });
  const preview =
    new URL(request.url).searchParams.has("preview") &&
    /^image\/(png|jpeg|webp|gif)$/.test(file.type);
  return new Response(new Uint8Array(file.content), {
    headers: {
      "Content-Type": preview ? file.type : "application/octet-stream",
      "Content-Disposition":
        (preview ? "inline" : "attachment") +
        "; filename*=UTF-8''" +
        encodeURIComponent(file.name).replaceAll("'", "%27"),
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cache-Control": "private, no-store",
    },
  });
}
