import { finish } from "@/features/auth/oidc";
import { appOrigin } from "@/features/auth/origin";
import { getSession } from "@/features/auth/session";

export async function GET(request: Request) {
  const origin = appOrigin();
  if (!origin) return new Response(null, { status: 404 });
  let path: string;
  try {
    path = await finish(new URL(request.url).search);
  } catch {
    path = (await getSession()) ? "/settings?sso=error" : "/login?sso=error";
  }
  return new Response(null, {
    status: 303,
    headers: {
      Location: origin + path,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
