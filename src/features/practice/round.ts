import {
  type Attempt,
  type Card,
  type Mode,
  select,
  words,
} from "../../domain/core";
import { db, begin } from "../../data/db";
import { go } from "../../app/navigation";

export const timed = new Set<string>();
export async function start(
  ids: string[],
  mode: Mode = "Custom",
  diag = false,
) {
  if (!ids.length) return;
  await begin(ids, mode, diag);
  const s = await db.sessions.where("status").equals("active").first();
  if (s) timed.add(s.id);
  go("practice");
  window.scrollTo(0, 0);
}
export const startReview = (queued: Map<string, Card>, first: Attempt[]) =>
  start(
    select(words, queued, first, Date.now(), { fresh: 0, review: 0 }, "Review"),
    "Review",
  );
