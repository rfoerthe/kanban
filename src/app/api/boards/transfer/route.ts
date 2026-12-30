import { revalidatePath } from "next/cache";
import { getSession } from "@/features/auth/session";
import { exportBoard, importBoard } from "@/features/boards/transfer";
import { audit } from "@/features/boards/management";
import { idSchema } from "@/lib/validation";
import { boundedBody, privateJson } from "@/lib/http";

export async function GET(request: Request) {
  const actor = await getSession();
  if (actor?.role !== "ADMIN") return new Response(null, { status: 403 });
  const id = idSchema.safeParse(new URL(request.url).searchParams.get("board"));
  if (!id.success) return new Response(null, { status: 400 });
  const data = await exportBoard(id.data);
  await audit(actor, "BOARD_EXPORTED", id.data);
  const result = privateJson(data);
  result.headers.set("Content-Disposition", 'attachment; filename="kanban-' + id.data + '.json"');
  return result;
}

export async function POST(request: Request) {
  const actor = await getSession();
  if (
    actor?.role !== "ADMIN" ||
    request.headers.get("x-kanban-import") !== "1" ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return new Response(null, { status: 403 });
  try {
    const id = await importBoard(actor, JSON.parse(await boundedBody(request, 32 * 1024 * 1024)), {
      members: request.headers.get("x-kanban-members") === "yes",
      schedules: request.headers.get("x-kanban-schedules") === "yes",
    });
    revalidatePath("/(workspace)", "layout");
    return privateJson({ id }, 201);
  } catch {
    return privateJson({ error: "Invalid or oversized board file." }, 400);
  }
}
