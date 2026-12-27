import { Heart } from "lucide-react";
import { edit } from "../data/db";
import { useData } from "../app/context";

export function HeartButton({ id }: { id: string }) {
  const saved = useData().notes.get(id)?.saved;
  return (
    <button
      className="icon"
      aria-label={saved ? "Unsave" : "Save"}
      aria-pressed={!!saved}
      onClick={() => edit(id, { saved: !saved })}
    >
      <Heart fill={saved ? "currentColor" : "none"} />
    </button>
  );
}
