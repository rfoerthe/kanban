"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

export class FormError extends Error {}

export function useMutation(message = "Could not save your changes. Please try again.") {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const router = useRouter();

  function run(action: () => Promise<void>) {
    if (pending) return;
    setError("");
    start(async () => {
      try {
        await action();
      } catch (reason) {
        setError(reason instanceof FormError ? reason.message : message);
        router.refresh();
      }
    });
  }

  return { pending, error, setError, run };
}
