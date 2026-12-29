import "server-only";
import { redirect } from "next/navigation";
import { getSession } from "./session";

export function safeDestination(value: unknown) {
  return typeof value === "string" &&
    /^\/(?:boards|tasks)(?:\/[\w-]{1,128})?$|^\/(?:settings|admin\/users)$/.test(value)
    ? value
    : "/boards";
}

export async function pageUser(path: string) {
  const user = await getSession();
  if (!user) redirect("/login?next=" + encodeURIComponent(safeDestination(path)));
  return user;
}
