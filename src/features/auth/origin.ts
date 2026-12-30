import "server-only";
export function appOrigin() {
  const url = URL.parse(process.env.KANBAN_ORIGIN ?? "");
  if (!url || url.username || url.password) return null;
  if (
    url.protocol === "https:" ||
    (url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))
  )
    return url.origin;
  return null;
}
