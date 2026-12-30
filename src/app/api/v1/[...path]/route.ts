import { after } from "next/server";
import { deliver } from "@/features/integrations/destinations";
import { api } from "@/features/integrations/api";
async function route(request: Request, context: RouteContext<"/api/v1/[...path]">) {
  const { path } = await context.params;
  const result = await api(request, path);
  if (result.ok && request.method !== "GET" && process.env.KANBAN_DELIVERIES === "enabled")
    after(async () => {
      await deliver(5);
    });
  return result;
}
export { route as GET, route as POST, route as PATCH, route as DELETE };
