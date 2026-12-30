"use client";
import { useTranslator } from "@/features/i18n/locale";

import { Star } from "lucide-react";
import { useMutation } from "@/components/use-mutation";
import { Button } from "@/components/ui/button";
import { changeFavorite } from "../view-actions";
export function Favorite({ board }: { board: { id: string; favorite: boolean } }) {
  const tr = useTranslator();

  const { run, pending, error } = useMutation();
  return (
    <Button
      title={error || tr("Favorite")}
      size="icon-sm"
      variant="ghost"
      aria-label={tr("Favorite")}
      aria-pressed={board.favorite}
      disabled={pending}
      onClick={() => run(() => changeFavorite(board.id, !board.favorite))}
    >
      <Star className={board.favorite ? "fill-amber-400 text-amber-500" : ""} />
    </Button>
  );
}
