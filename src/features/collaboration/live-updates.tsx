"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function LiveUpdates({ revision }: { revision: string }) {
  const router = useRouter();
  useEffect(() => {
    let stream: EventSource | undefined;
    let last = revision;
    function connect() {
      stream?.close();
      if (document.hidden) return;
      stream = new EventSource("/api/live");
      stream.onmessage = (event) => {
        if (event.data === "expired") {
          stream?.close();
          router.refresh();
          return;
        }
        if (event.data !== last) {
          last = event.data;
          router.refresh();
        }
      };
    }
    connect();
    document.addEventListener("visibilitychange", connect);
    return () => {
      stream?.close();
      document.removeEventListener("visibilitychange", connect);
    };
  }, [revision, router]);
  return null;
}
