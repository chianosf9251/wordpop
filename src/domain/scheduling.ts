import { createEmptyCard, fsrs, type Grade, Rating, State } from "ts-fsrs";
import type { Attempt, Card, Skill } from "./core";

// Bump this when the library or a parameter changes, so stored cards are rebuilt.
export const SCHEDULER = "fsrs6-r90-v1";
// Fuzz stays off so every device replays the same log into the same schedule.
const scheduler = fsrs({
  request_retention: 0.9,
  enable_fuzz: false,
  learning_steps: ["10m"],
  relearning_steps: ["10m"],
});
export const MASTERED_DAYS = 30;
const AGAIN_LATER = 600_000;

// A valid alternative says nothing about recall of the target, so it has none.
export function rating(a: Pick<Attempt, "result" | "easy">): Grade | null {
  if (a.result === "Alternative") return null;
  if (a.result === "Assisted") return Rating.Hard;
  if (a.result === "Target") return a.easy ? Rating.Easy : Rating.Good;
  return Rating.Again;
}

export function schedule(
  c: Card | undefined,
  a: Attempt,
  first: boolean,
): Card {
  const grade = rating(a);
  const counts = {
    wordId: a.wordId,
    scheduler: SCHEDULER,
    lastAt: a.at,
    lastResult: a.result,
    firstCount: (c?.firstCount || 0) + Number(first),
    correctCount:
      (c?.correctCount || 0) + Number(first && a.result === "Target"),
  };
  const known = c?.state ? c : undefined;
  if (grade === null)
    return {
      ...c,
      ...counts,
      dueAt: a.at + AGAIN_LATER,
      stage: c?.stage || 0,
      lapses: c?.lapses || 0,
      lastScheduledDay: c?.lastScheduledDay ?? null,
    };
  const next = scheduler.next(
    known
      ? {
          due: new Date(known.dueAt),
          stability: known.stability!,
          difficulty: known.difficulty!,
          state: known.state as State,
          reps: known.reps!,
          lapses: known.lapses,
          learning_steps: known.learningSteps!,
          scheduled_days: known.scheduledDays!,
          elapsed_days: 0,
          last_review: new Date(known.reviewedAt!),
        }
      : createEmptyCard(new Date(a.at)),
    new Date(a.at),
    grade,
  ).card;
  const mastered =
    next.state === State.Review &&
    next.stability >= MASTERED_DAYS &&
    a.result === "Target";
  return {
    ...counts,
    dueAt: next.due.getTime(),
    stability: next.stability,
    difficulty: next.difficulty,
    state: next.state,
    reps: next.reps,
    lapses: next.lapses,
    learningSteps: next.learning_steps,
    scheduledDays: next.scheduled_days,
    reviewedAt: a.at,
    lastScheduledDay: a.studyDay,
    stage: next.state !== State.Review ? 0 : mastered ? 4 : 2,
  };
}

export const skillOf = (a: Pick<Attempt, "skill">): Skill =>
  a.skill || "recall";

/** Rebuild one skill's cards from the attempt log, in any input order. */
export function replay(attempts: Attempt[], skill: Skill = "recall") {
  const cards = new Map<string, Card>(),
    seen = new Set<string>();
  for (const a of [...attempts].sort(
    (a, b) => a.at - b.at || a.id.localeCompare(b.id),
  )) {
    if (!a.schedulerEligible || skillOf(a) !== skill) continue;
    const key = a.wordId + ":" + a.studyDay;
    cards.set(a.wordId, schedule(cards.get(a.wordId), a, !seen.has(key)));
    seen.add(key);
  }
  return cards;
}
