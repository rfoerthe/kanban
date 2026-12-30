import "server-only";
import { redirect } from "next/navigation";
import { getSession } from "./session";

export function safeDestination(value: unknown) {
  if (typeof value !== "string") return "/boards";
  if (/^\/(tasks|planning|analytics|search|automation|integrations)\?/.test(value)) {
    const params = new URLSearchParams(value.slice(value.indexOf("?") + 1));
    return value.split("?")[0] + "?" + params.toString();
  }
  return /^\/(?:(?:boards|tasks)(?:\/[\w-]{1,128})?|settings|dashboard|planning|analytics|search|automation|integrations|inbox|admin\/(?:users|workspace))$/.test(
    value
  )
    ? value
    : "/boards";
}

export async function pageUser(path: string) {
  const user = await getSession();
  if (!user) redirect("/login?next=" + encodeURIComponent(safeDestination(path)));
  return user;
}
