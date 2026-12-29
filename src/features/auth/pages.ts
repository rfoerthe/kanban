import "server-only";
import { redirect } from "next/navigation";
import { getSession } from "./session";

export function safeDestination(value: unknown) {
  if (typeof value !== "string") return "/boards";
  if (value.startsWith("/tasks?")) {
    const params = new URLSearchParams(value.slice("/tasks?".length));
    return "/tasks?" + params.toString();
  }
  return /^\/(?:(?:boards|tasks)(?:\/[\w-]{1,128})?|settings|admin\/users)$/.test(value)
    ? value
    : "/boards";
}

export async function pageUser(path: string) {
  const user = await getSession();
  if (!user) redirect("/login?next=" + encodeURIComponent(safeDestination(path)));
  return user;
}
