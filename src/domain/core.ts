import seed from "../content/catalog.v1.json";
import { DateTime } from "luxon";
import { z } from "zod";
import series from "../content/series.json";
import expansion from "../content/expansion.json";
// Drafted pronunciations for the words that did not come with one.
import drafted from "../content/ipa.json";
// IDs of the entries shipped with the app.
export const curated = new Set(
  [...seed, ...series, ...expansion].map((w) => w.id),
);
export const editable = z.object({
  id: z.string().refine((x) => curated.has(x) || z.uuid().safeParse(x).success),
  target: z.string().trim().min(1).max(120),
  topic: z.string().trim().min(1).max(120),
  type: z.enum(["Noun", "Verb", "Phrase", "Adjective", "Adverb", "Other"]),
  definition: z.string().trim().min(1).max(1000),
  zhHint: z.string().max(300).nullable(),
  aliases: z.array(z.string().min(1).max(120)),
  tags: z.array(z.string().min(1).max(120)),
  exampleTemplate: z
    .string()
    .max(500)
    .refine((x) => x.split("___").length === 2),
  removed: z.boolean(),
  addedAt: z.number().int().nonnegative().optional(),
  ipa: z.string().max(200).optional(),
});
export type Change = z.infer<typeof editable>;
export type Word = Omit<(typeof seed)[number], "zhHint"> & {
  zhHint: string | null;
  addedAt?: number;
  // Estimates, present on curated entries only.
  cefr?: string;
  ipa?: string;
};
export const words: Word[] = [];
export const topics: string[] = [];
const index = new Map<string, Word>();
/** Words from before dates were kept count as added on December 27, 2026. */
export const UNDATED = Date.UTC(2026, 11, 27, 12);
// Capitals alone do not make another word.
const sameSpelling = (a: string, b: string) =>
  a.toLowerCase() === b.toLowerCase();
/**
 * The pronunciation an edit should keep. A built-in word's stays with the app,
 * so a corrected draft still reaches it.
 */
export const keptIpa = (w: Word | undefined, target: string) =>
  w?.ipa && !curated.has(w.id) && sameSpelling(w.target, target)
    ? { ipa: w.ipa }
    : {};
export function refresh(changes: Change[]) {
  index.clear();
  const sounds: Record<string, string> = drafted;
  for (const w of seed)
    index.set(w.id, { ...w, tags: ["Everyday"], ipa: sounds[w.id] });
  const add = (
    w: Omit<Change, "removed" | "type"> & { type: string },
    second = "",
    contrast = "",
    extra: Partial<Word> = {},
  ) =>
    index.set(w.id, {
      ...w,
      second,
      contrast,
      collocation: "",
      acceptedForms: [w.target],
      promptKind: "cloze",
      media: {
        ...seed[0].media,
        description: w.definition,
        path: "",
        poster: "",
        kind: "Context",
      },
      ...extra,
    });
  for (const w of series)
    add({ ...w, aliases: [] }, w.second, w.contrast, { ipa: sounds[w.id] });
  for (const { collocation, cefr, ipa, ...w } of expansion)
    add({ aliases: [], ...w }, "", "", { collocation, cefr, ipa });
  for (const c of changes) {
    const w = index.get(c.id);
    if (w && sameSpelling(w.target, c.target)) index.set(c.id, { ...w, ...c });
    else add(c);
  }
  const removed = new Set(changes.filter((c) => c.removed).map((c) => c.id));
  for (const [id, w] of index)
    if (!w.addedAt) index.set(id, { ...w, addedAt: UNDATED });
  words.splice(
    0,
    words.length,
    ...[...index.values()].filter((w) => !removed.has(w.id)),
  );
  topics.splice(0, topics.length, ...new Set(words.map((w) => w.topic)));
}
refresh([]);

export const find = (id: string) => index.get(id)!;
export const diagnostic = [1, 15, 11, 60, 66, 39, 94, 58, 77, 89].map(
  (i) => words[i - 1].id,
);
export const day = (at: number, zone: string) =>
  DateTime.fromMillis(at, { zone }).toISODate()!;
export const norm = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[-‐‑–]/g, " ")
    .trim()
    .replace(/[.!?,;:。！？]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
export function grade(w: Word, input: string, hints: string[], skip = false) {
  if (skip) return "Skip";
  const a = norm(input).replace(
    w.promptKind === "label"
      ? /^(a|an|the) /
      : w.promptKind === "action"
        ? /^to /
        : /^$/,
    "",
  );
  const exact = w.acceptedForms.map(norm).includes(a);
  if (!exact && !w.aliases.map(norm).includes(a)) return "Miss";
  return hints.length ? "Assisted" : exact ? "Target" : "Alternative";
}
export function almost(a: string, b: string) {
  a = norm(a);
  b = norm(b);
  if (
    b.length < 5 ||
    /\s/.test(a + b) ||
    Math.abs(a.length - b.length) > 1 ||
    a === b
  )
    return false;
  let i = 0;
  while (a[i] === b[i]) i++;
  return (
    a.slice(i + Number(a.length >= b.length)) ===
    b.slice(i + Number(b.length >= a.length))
  );
}
export function rank(w: Word, q: string, note = "") {
  const k = norm(q),
    t = norm(w.target),
    a = w.aliases.map(norm);
  const all = norm(
    [
      t,
      ...a,
      w.definition,
      w.second,
      w.exampleTemplate,
      w.zhHint,
      w.collocation,
      w.topic,
      ...w.tags,
      note,
    ].join(" "),
  );
  return t === k
    ? 0
    : t.startsWith(k)
      ? 1
      : a.includes(k)
        ? 2
        : k.split(" ").every((x) => all.includes(x))
          ? 3
          : 4;
}
const id = editable.shape.id,
  num = z.number().int().nonnegative(),
  uuid = z.uuid(),
  date = z.iso.date(),
  zone = z.string().refine((x) => DateTime.now().setZone(x).isValid);
export const results = [
  "Target",
  "Alternative",
  "Assisted",
  "Miss",
  "Skip",
] as const;
const result = z.enum(results),
  mode = z.enum(["Daily", "Saved", "Custom", "Review", "Retry"]),
  hints = z.array(z.enum(["Definition", "Letters", "中文"])),
  version = z.literal(1);
export type Mode = z.infer<typeof mode>;
const attempt = z.object({
  id: uuid,
  wordId: id,
  sessionId: uuid,
  position: num,
  tryNo: num,
  at: num,
  studyDay: date,
  timezone: zone,
  result,
  hintKinds: hints,
  elapsedActiveMs: num.nullable(),
  mode,
  schedulerEligible: z.boolean(),
  catalogVersion: version,
  gradingVersion: version,
  skill: z.enum(["recognition", "recall"]).optional(),
  // Set by an earlier "That was easy" button; kept so those schedules hold.
  easy: z.boolean().optional(),
});
const card = z.object({
  wordId: id,
  stage: num.max(5),
  lastAt: num,
  dueAt: num,
  lastScheduledDay: date.nullable(),
  correctCount: num,
  firstCount: num,
  lapses: num,
  lastResult: result,
  // FSRS memory state. Absent on cards saved before FSRS; they are rebuilt.
  scheduler: z.string().optional(),
  stability: z.number().optional(),
  difficulty: z.number().optional(),
  state: num.max(3).optional(),
  reps: num.optional(),
  learningSteps: num.optional(),
  scheduledDays: num.optional(),
  reviewedAt: num.optional(),
});
/** A status and review date the learner set by hand, and when. */
const plan = z.object({
  status: z.enum([
    "Newly discovered",
    "Learning",
    "Familiar",
    "Actively mastered",
  ]),
  dueAt: num,
  at: num,
});
const entry = z.object({
  wordId: id,
  saved: z.boolean(),
  note: z.string().max(4000),
  challenge: z.boolean().optional(),
  ambiguous: z.boolean(),
  example: z.string().max(500).optional(),
  // Every change by hand, oldest first. A lone one is from an earlier build.
  plan: z.union([plan, z.array(plan)]).optional(),
  updatedAt: num,
});
const unique = (xs: string[]) => new Set(xs).size === xs.length;
const session = z
  .object({
    id: uuid,
    ids: z.array(id).min(1).refine(unique),
    position: num,
    mode,
    phase: z.enum(["question", "feedback", "summary"]),
    status: z.enum(["active", "closed"]),
    hints,
    feedback: z.string().max(300).optional(),
    startedAt: num,
    updatedAt: num,
    diagnostic: z.boolean(),
  })
  .refine((s) => s.position < s.ids.length);
export const backgrounds = [
  "mist",
  "sage",
  "sand",
  "rose",
  "lavender",
  "slate",
] as const;
const settings = z.object({
  changes: z.array(editable).default([]),
  key: z.literal("prefs"),
  // The single goal of earlier versions; kept so old backups still load.
  goal: num.refine((n) => [5, 10, 15, 20].includes(n)),
  newGoal: num.max(100).optional(),
  reviewGoal: num.max(100).optional(),
  theme: z.enum(["light", "dark", "system"]),
  // Absent means mist.
  background: z.enum(backgrounds).optional(),
  timezone: zone,
  mandarin: z.boolean(),
  motion: z.boolean(),
  voice: z.string(),
  rate: z.number().min(0.5).max(2),
  diagnosed: z.boolean(),
  schemaVersion: version,
  catalogVersion: version,
  exportedAt: num,
});
export type Attempt = z.infer<typeof attempt>;
export type Card = z.infer<typeof card>;
export type Skill = NonNullable<Attempt["skill"]>;
export type Entry = z.infer<typeof entry>;
export type Plan = z.infer<typeof plan>;
export type Session = z.infer<typeof session>;
export type Prefs = z.infer<typeof settings>;
export const defaults: Prefs = {
  changes: [],
  key: "prefs",
  goal: 10,
  theme: "system",
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  mandarin: true,
  motion: true,
  voice: "",
  rate: 1,
  diagnosed: false,
  schemaVersion: 1,
  catalogVersion: 1,
  exportedAt: 0,
};
export const snapshot = z
  .object({
    schemaVersion: version,
    catalogVersion: version,
    exportedAt: num,
    settings: z.array(settings).length(1),
    sessions: z.array(session),
    attempts: z.array(attempt),
    cards: z.array(card),
    notebook: z.array(entry),
  })
  .refine((b) => {
    const sessions = new Map(b.sessions.map((s) => [s.id, s]));
    const graded = new Set(
      b.attempts.map((a) => a.sessionId + "-" + a.position),
    );
    const changes = b.settings[0].changes,
      valid = new Set([...curated, ...changes.map((w) => w.id)]);
    return (
      unique(changes.map((c) => c.id)) &&
      b.sessions.every((s) =>
        s.ids.every(
          (_, i) =>
            graded.has(s.id + "-" + i) ===
            (i < s.position || (i === s.position && s.phase !== "question")),
        ),
      ) &&
      b.cards.every((c) => c.correctCount <= c.firstCount) &&
      b.sessions.every((s) => s.ids.every((x) => valid.has(x))) &&
      [...b.cards, ...b.notebook].every((c) => valid.has(c.wordId)) &&
      sessions.size === b.sessions.length &&
      b.sessions.filter((s) => s.status === "active").length <= 1 &&
      unique(b.cards.map((c) => c.wordId)) &&
      unique(b.notebook.map((n) => n.wordId)) &&
      unique(b.attempts.map((a) => a.id)) &&
      unique(
        b.attempts.map((a) => [a.sessionId, a.position, a.tryNo].join()),
      ) &&
      b.attempts.every(
        (a) =>
          sessions.get(a.sessionId)?.ids[a.position] === a.wordId &&
          day(a.at, a.timezone) === a.studyDay,
      )
    );
  });
export type Backup = z.infer<typeof snapshot>;
/** New words and reviews aimed for each day. */
export const targets = (p: Pick<Prefs, "newGoal" | "reviewGoal">) => ({
  fresh: p.newGoal ?? 10,
  review: p.reviewGoal ?? 20,
});
export const state = (c?: Card) =>
  !c ? "Unseen" : !c.stage ? "Learning" : c.stage < 4 ? "Review" : "Mastered";
export const eligible = (mode: Mode, now: number, c?: Card) =>
  !["Retry", "Saved"].includes(mode) && (!c || c.dueAt <= now);
/**
 * The words studied on each day, split into new ones and reviews. Skipping does
 * not study a word. It is a review if it was tried on an earlier day, even
 * skipped, or had been given a status by hand. Otherwise it is new.
 */
export function studied(attempts: Attempt[], notes: Iterable<Entry> = []) {
  const firstDay = new Map<string, string>(),
    began = new Map<string, Map<string, number>>(),
    marked = new Map<string, number>();
  for (const a of attempts) {
    const seen = firstDay.get(a.wordId);
    if (!seen || a.studyDay < seen) firstDay.set(a.wordId, a.studyDay);
    if (a.result === "Skip") continue;
    if (!began.has(a.studyDay)) began.set(a.studyDay, new Map());
    const ids = began.get(a.studyDay)!;
    ids.set(a.wordId, Math.min(a.at, ids.get(a.wordId) ?? a.at));
  }
  for (const n of notes) {
    const set = [n.plan ?? []]
      .flat()
      .filter((p) => p.status !== "Newly discovered")
      .map((p) => p.at);
    if (set.length) marked.set(n.wordId, Math.min(...set));
  }
  return new Map(
    [...began].map(([d, ids]) => {
      const fresh: string[] = [],
        reviewed: string[] = [];
      for (const [id, at] of ids)
        (firstDay.get(id)! < d || marked.get(id)! < at ? reviewed : fresh).push(
          id,
        );
      return [d, { fresh, reviewed }];
    }),
  );
}
export function metrics(
  attempts: Attempt[],
  today: string,
  notes: Iterable<Entry> = [],
) {
  const activity = studied(attempts, notes),
    seen = new Set<string>();
  const first = attempts.filter((a) => {
    const key = a.studyDay + a.wordId;
    // Recall figures ignore meaning choices.
    if (a.skill === "recognition") return false;
    if (!a.schedulerEligible || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  let streak = 0,
    d = DateTime.fromISO(today, { zone: "UTC" });
  if (!activity.has(today)) d = d.minus({ days: 1 });
  while (activity.has(d.toISODate()!)) {
    streak++;
    d = d.minus({ days: 1 });
  }
  return {
    first,
    activity,
    streak,
    fresh: activity.get(today)?.fresh.length ?? 0,
    reviewed: activity.get(today)?.reviewed.length ?? 0,
  };
}
export const accuracy = (a: Attempt[], comm = false) =>
  a.filter((x) => x.result === "Target" || (comm && x.result === "Alternative"))
    .length;
export function select(
  pool: Word[],
  cards: Map<string, Card>,
  first: Attempt[],
  now: number,
  left: { fresh: number; review: number },
  mode: Mode,
) {
  const c = (w: Word) => cards.get(w.id)!;
  const due = pool
    .filter((w) => c(w)?.dueAt <= now)
    .sort(
      (a, b) =>
        c(a).dueAt - c(b).dueAt ||
        c(b).lapses - c(a).lapses ||
        a.id.localeCompare(b.id),
    );
  if (mode !== "Daily")
    return (mode === "Review" ? due : pool).map((w) => w.id);
  const weight = (t: string) => {
    const rows = first.filter((a) => find(a.wordId).topic === t);
    return rows.length >= 5 ? accuracy(rows) / rows.length : 1;
  };
  const groups = topics
    .map((topic, i) => ({
      weight: weight(topic),
      i: (i + topics.length - (first.length % topics.length)) % topics.length,
      items: pool.filter((w) => !c(w) && w.topic === topic),
    }))
    .sort((a, b) => a.weight - b.weight || a.i - b.i);
  const fresh = Array.from(
    { length: Math.max(0, ...groups.map((g) => g.items.length)) },
    (_, i) => groups.map((g) => g.items[i]),
  )
    .flat()
    .filter(Boolean);
  return [...due.slice(0, left.review), ...fresh.slice(0, left.fresh)].map(
    (w) => w.id,
  );
}
