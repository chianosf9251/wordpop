import { norm, type Card, type Session, type Skill, type Word } from "./core";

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

// Words that say nothing about what a definition is about.
const filler = new Set(
  "that this with from your someone something somebody about into more than have been being when what which will them they their make very used usually".split(
    " ",
  ),
);

/** The meaningful words of a definition, cut short so that endings match. */
const gist = (text: string) =>
  new Set(
    text
      .toLowerCase()
      .split(/[^a-z]+/)
      .filter((x) => x.length > 3 && !filler.has(x))
      .map((x) => x.slice(0, 5)),
  );

/** Whether two entries answer to the same name, so both could be right. */
function same(a: Word, b: Word) {
  const names = (x: Word) => [x.target, ...x.aliases].map(norm);
  return names(a).some((n) => names(b).includes(n));
}

/**
 * Four definitions in an order that is stable for one round. The wrong three
 * come from the closest words, so the meaning has to be known, not guessed.
 */
function choices(w: Word, pool: Word[], seed: string) {
  // Which definitions are wrong and where each one sits use separate hashes;
  // sharing one would always put the right answer in the same place.
  const picked = (x: Word) => hash(seed + w.id + x.id),
    placed = (x: Word) => hash("place" + seed + w.id + x.id);
  const about = gist(w.definition);
  // Part of speech counts most: the odd one out is easy to spot by grammar.
  const closeness = (x: Word) =>
    (x.type === w.type ? 16 : 0) +
    (x.topic === w.topic ? 8 : 0) +
    Math.min(3, [...gist(x.definition)].filter((g) => about.has(g)).length) *
      3 -
    // A much longer or shorter definition stands out.
    Math.min(4, Math.abs(x.definition.length - w.definition.length) / 12);
  const others = pool
    .filter(
      (x) => x.id !== w.id && x.definition !== w.definition && !same(w, x),
    )
    .map((x) => ({ x, score: closeness(x) }))
    .sort((a, b) => b.score - a.score || picked(a.x) - picked(b.x));
  const unique = [
    ...new Map(others.map(({ x }) => [x.definition, x])).values(),
  ];
  // Draw from a few more than needed, so each round can differ, but not so
  // many that a word from another topic gets in when the topic has enough.
  const near = unique.filter(
    (x) => x.topic === w.topic && x.type === w.type,
  ).length;
  const wrong = unique
    .slice(0, near < 3 ? 6 : Math.min(6, near))
    .sort((a, b) => picked(a) - picked(b))
    .slice(0, 3);
  return [w, ...wrong]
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
      definition: w.definition,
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
