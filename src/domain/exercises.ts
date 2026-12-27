import type { Card, Session, Skill, Word } from "./core";

export type ExerciseType = "visual" | "cloze" | "definition" | "meaning";
export type Exercise = {
  type: ExerciseType;
  skill: Skill;
  heading: string;
  /** Text shown before the attempt. */
  sentence?: string;
  definition?: string;
  /** Meaning choice only. */
  options?: { id: string; text: string }[];
};

// These pictures are ambiguous without their sentence.
const needsSentence = new Set(
  "004 011 021 023 034 041 042 052 055 062 071 072 074 075 081 084 091 093"
    .split(" ")
    .map((n) => "wp" + n),
);

/**
 * The skill to practise now. Only Daily and Review rounds introduce or review
 * recognition; other rounds test recall.
 */
export function skillFor(s: Session, recall?: Card, recognition?: Card): Skill {
  if (s.diagnostic || !["Daily", "Review"].includes(s.mode)) return "recall";
  // Judged at the start of the round, so the question cannot change on screen.
  const due = (c?: Card) => !!c && c.dueAt <= s.startedAt;
  if (due(recall)) return "recall";
  if (due(recognition)) return "recognition";
  if (recall) return "recall";
  // Recall unlocks after the first successful recognition.
  return recognition?.stage ? "recall" : "recognition";
}

/** The card that decides when a word is next offered. */
export function queueCard(recall?: Card, recognition?: Card) {
  if (!recognition) return recall;
  if (recall) return recall.dueAt <= recognition.dueAt ? recall : recognition;
  // Recognised but never recalled: recall is ready shortly afterwards.
  return recognition.stage
    ? { ...recognition, dueAt: recognition.lastAt + 600_000 }
    : recognition;
}

function hash(text: string) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** Four definitions in an order that is stable for one round. */
function choices(w: Word, pool: Word[], seed: string) {
  // Which definitions are wrong and where each one sits use separate hashes;
  // sharing one would always put the right answer in the same place.
  const picked = (x: Word) => hash(seed + w.id + x.id),
    placed = (x: Word) => hash("place" + seed + w.id + x.id);
  const others = pool
    .filter((x) => x.id !== w.id && x.definition !== w.definition)
    .sort(
      (a, b) =>
        Number(a.type !== w.type) - Number(b.type !== w.type) ||
        picked(a) - picked(b),
    );
  const unique = [...new Map(others.map((x) => [x.definition, x])).values()];
  return [w, ...unique.slice(0, 3)]
    .sort((a, b) => placed(a) - placed(b))
    .map((x) => ({ id: x.id, text: x.definition }));
}

export function buildExercise(
  w: Word,
  skill: Skill,
  pool: Word[],
  seed: string,
  recall?: Card,
): Exercise {
  if (skill === "recognition")
    return {
      type: "meaning",
      skill,
      heading: "What does “" + w.target + "” mean?",
      options: choices(w, pool, seed),
    };
  if (w.media.path) {
    const label = w.promptKind === "label",
      action = w.promptKind === "action";
    return {
      type: "visual",
      skill,
      heading: label
        ? "What is this?"
        : action
          ? "What are they doing?"
          : "What would you say?",
      sentence:
        !label || needsSentence.has(w.id) ? w.exampleTemplate : undefined,
    };
  }
  // Text cards alternate between the sentence and the bare definition.
  if (recall?.stage && (recall.reps || 0) % 2 === 0)
    return {
      type: "definition",
      skill,
      heading: "Which word means this?",
      definition: w.definition,
    };
  return {
    type: "cloze",
    skill,
    heading: "Fill in the blank",
    sentence: w.exampleTemplate,
    definition: w.definition,
  };
}

/** One card per word, for building queues and counting what is due. */
export function queue(
  recall: Map<string, Card>,
  recognition: Map<string, Card>,
) {
  const cards = new Map(recall);
  for (const [id, c] of recognition)
    cards.set(id, queueCard(recall.get(id), c)!);
  return cards;
}
