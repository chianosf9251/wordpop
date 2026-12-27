import { type Attempt, type Card, type Word } from "./core";
import { skillOf } from "./scheduling";

export const NEW_PER_ROUND = 10;

/** Words never tried in either skill. */
export const unseen = (pool: Word[], queue: Map<string, Card>) =>
  pool.filter((w) => !queue.has(w.id));

/** Words whose queued card has come due. */
export const dueWords = (pool: Word[], queue: Map<string, Card>, now: number) =>
  pool.filter((w) => queue.get(w.id)?.dueAt! <= now);

/** Categories in catalogue order; only those with new words unless `all`. */
export function categories(
  pool: Word[],
  queue: Map<string, Card>,
  all = false,
) {
  const groups = new Map<string, { fresh: string[]; total: number }>();
  for (const w of pool) {
    const g = groups.get(w.topic) || { fresh: [], total: 0 };
    g.total++;
    if (!queue.has(w.id)) g.fresh.push(w.id);
    groups.set(w.topic, g);
  }
  return [...groups]
    .map(([name, g]) => ({ name, ...g }))
    .filter((g) => all || g.fresh.length);
}

/** Distinct words, newest first. */
function recent(attempts: Attempt[], keep: (a: Attempt) => boolean) {
  return [
    ...new Set(
      [...attempts]
        .sort((a, b) => b.at - a.at)
        .filter(keep)
        .map((a) => a.wordId),
    ),
  ];
}
export const recentlyLearned = (attempts: Attempt[]) =>
  recent(
    attempts,
    (a) => a.result === "Target" && skillOf(a) === "recall",
  ).slice(0, 6);

/** Words whose latest attempt was a miss or skip. */
export function needsPractice(attempts: Attempt[]) {
  const latest = new Map<string, Attempt>();
  for (const a of [...attempts].sort((x, y) => x.at - y.at))
    latest.set(a.wordId, a);
  return recent([...latest.values()], (a) =>
    ["Miss", "Skip"].includes(a.result),
  ).slice(0, 6);
}
