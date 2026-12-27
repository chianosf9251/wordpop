import "fake-indexeddb/auto";
import { beforeEach, expect, it } from "vitest";
import {
  type Attempt,
  type Card,
  type Session,
  find,
  grade,
  norm,
  refresh,
  words,
} from "../src/domain/core";
import {
  categories,
  needsPractice,
  recentlyLearned,
  unseen,
} from "../src/domain/plan";
import {
  buildExercise,
  queue,
  queueCard,
  skillFor,
} from "../src/domain/exercises";
import {
  act,
  backup,
  begin,
  db,
  edit,
  importCsv,
  init,
  load,
  markEasy,
  replace,
} from "../src/data/db";
import { changeWord } from "../src/data/words";
import { cloudSnapshot, mergeSnapshots } from "../src/data/sync-merge";
import { toCsv } from "../src/domain/csv";
import { status } from "../src/domain/status";

const at = Date.UTC(2026, 2, 7, 12),
  DAY = 86400000;
const card = (dueAt: number, stage = 2, reps = 1) =>
  ({ dueAt, stage, reps, lastAt: dueAt - DAY }) as Card;
const session = (mode: Session["mode"], diagnostic = false) =>
  ({ mode, diagnostic, startedAt: at }) as Session;
const text = (parts: unknown) => JSON.stringify(parts).toLowerCase();
const leaks = (w: ReturnType<typeof find>, shown: string) =>
  [w.target, ...w.acceptedForms].some((form) =>
    new RegExp(
      "(?<![\\p{L}])" +
        form.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&") +
        "(?![\\p{L}])",
      "u",
    ).test(shown),
  );

it("never shows the answer before a recall attempt, for any word", () => {
  const leaked: string[] = [];
  for (const w of words)
    for (const recall of [undefined, card(at, 2, 1), card(at, 2, 2)]) {
      const e = buildExercise(w, "recall", words, "seed", recall);
      expect(e.options).toBeUndefined();
      // Everything the screen renders: the prompt and the picture's alt text.
      const shown = text([e, w.media.path && w.media.description]);
      if (leaks(w, shown)) leaked.push(w.id + " " + e.type);
    }
  expect(leaked).toEqual([]);
});
it("offers four distinct definitions, one right, in a stable order", () => {
  for (const w of words) {
    const e = buildExercise(w, "recognition", words, "seed");
    expect(e.type).toBe("meaning");
    expect(new Set(e.options!.map((o) => o.text)).size).toBe(4);
    expect(e.options!.filter((o) => o.id === w.id)).toHaveLength(1);
    expect(e).toEqual(buildExercise(w, "recognition", words, "seed"));
  }
  const places = words
    .slice(0, 40)
    .map((w) =>
      buildExercise(w, "recognition", words, "seed").options!.findIndex(
        (o) => o.id === w.id,
      ),
    );
  expect(new Set(places).size).toBe(4);
});
it("draws the wrong definitions from the closest words", () => {
  const w = find("wp001");
  for (const seed of ["a", "b", "c"]) {
    const others = buildExercise(w, "recognition", words, seed)
      .options!.filter((o) => o.id !== w.id)
      .map((o) => find(o.id));
    for (const x of others)
      expect([x.topic, x.type], x.target).toEqual([w.topic, w.type]);
  }
});
it("picks each of the four types", () => {
  const picture = find("wp001"),
    plain = find("hc001");
  const type = (w: typeof picture, skill: "recall" | "recognition", c?: Card) =>
    buildExercise(w, skill, words, "s", c).type;
  expect(type(picture, "recall")).toBe("visual");
  expect(type(plain, "recall")).toBe("cloze");
  expect(type(plain, "recall", card(at, 2, 2))).toBe("definition");
  expect(type(plain, "recognition")).toBe("meaning");
});
it("introduces recognition first, only in Daily and Review", () => {
  expect(skillFor(session("Daily"))).toBe("recognition");
  expect(skillFor(session("Daily", true))).toBe("recall");
  expect(skillFor(session("Custom"))).toBe("recall");
  expect(skillFor(session("Saved"))).toBe("recall");
  expect(skillFor(session("Daily"), undefined, card(at + DAY, 0))).toBe(
    "recognition",
  );
  expect(skillFor(session("Daily"), undefined, card(at + DAY, 2))).toBe(
    "recall",
  );
  expect(skillFor(session("Review"), card(at - 1), card(at - 1))).toBe(
    "recall",
  );
  expect(skillFor(session("Review"), card(at + DAY), card(at - 1))).toBe(
    "recognition",
  );
});
it("queues one card per word", () => {
  expect(queueCard(card(at + DAY), card(at))!.dueAt).toBe(at);
  expect(queueCard(card(at), card(at + DAY))!.dueAt).toBe(at);
  expect(queueCard(undefined, card(at + 2 * DAY, 2))!.dueAt).toBe(
    at - DAY + 2 * DAY + 600000,
  );
  expect(queue(new Map(), new Map()).size).toBe(0);
});

beforeEach(async () => {
  await replace();
  await init();
});
// Rounds are stamped with the real clock, so answers must be too.
const now = Date.now();
const answer = async (value: string, when: number) => {
  await act(
    (await load()).s!,
    { kind: "check", answer: value, skip: false, elapsed: null },
    when,
  );
  return (await load()).attempts.at(-1)!;
};
it("grades a meaning choice by ID and keeps it out of recall cards", async () => {
  await begin(["wp001", "wp002"], "Daily");
  const right = await answer("wp001", now);
  expect(right).toMatchObject({ skill: "recognition", result: "Target" });
  expect(await db.cards.count()).toBe(0);
  expect((await load()).recognition.get("wp001")!.stage).toBeGreaterThan(0);
  await act((await load()).s!, { kind: "next" });
  expect((await answer("wp005", now + 1)).result).toBe("Miss");
  // The next round asks the recognised word for recall.
  await begin(["wp001"], "Daily");
  const recalled = await answer("colander", now + DAY);
  expect(recalled).toMatchObject({ skill: "recall", result: "Target" });
  expect(await db.cards.count()).toBe(1);
});
it("reschedules a recall marked easy", async () => {
  await begin(["wp001"], "Custom");
  const event = await answer("colander", now);
  const before = (await db.cards.get("wp001"))!.dueAt;
  await markEasy(event.id);
  expect((await db.cards.get("wp001"))!.dueAt).toBeGreaterThan(before);
  expect((await load()).attempts[0].easy).toBe(true);
});

it("round-trips words, notes and edits through CSV without overwriting", async () => {
  const custom = {
    id: crypto.randomUUID(),
    target: '=SUM, "quoted"',
    topic: "Mine",
    type: "Phrase" as const,
    definition: "Line one\nline two, with comma",
    exampleTemplate: "I said ___.",
    zhHint: "中文",
    aliases: ["a, b"],
    tags: ["x", "y"],
    removed: false,
  };
  await changeWord(custom);
  await changeWord({ ...custom, id: "wp001", target: "colander", aliases: [] });
  await edit("wp001", { saved: true, note: "-note", example: "Mine." });
  const exportNow = async () => {
    const data = await load();
    return toCsv(words, data.notes);
  };
  const first = await exportNow();
  expect(first).toContain("\"'=SUM");
  await replace();
  expect(await importCsv(first)).toEqual({ added: 1, updated: 1, invalid: 0 });
  expect(await exportNow()).toBe(first);
  // A second import changes nothing, and local text wins.
  await edit("wp001", { note: "newer" });
  expect(await importCsv(first)).toEqual({ added: 0, updated: 0, invalid: 0 });
  expect((await load()).notes.get("wp001")!.note).toBe("newer");
  await expect(importCsv("a,b\n1,2")).rejects.toThrow("not a Wordpop CSV");
});
it("derives a status from both skills", () => {
  expect(status()).toBe("Newly discovered");
  expect(status(undefined, card(at, 0))).toBe("Learning");
  expect(status(undefined, card(at, 2))).toBe("Familiar");
  expect(status(card(at, 0), card(at, 2))).toBe("Learning");
  expect(status(card(at, 2))).toBe("Familiar");
  expect(status(card(at, 4))).toBe("Actively mastered");
});

it("plans new words and finds what needs practice", () => {
  refresh([]); // Earlier tests edit the shared word list.
  const queued = new Map([["wp001", card(at)]]);
  expect(unseen(words, queued)).toHaveLength(words.length - 1);
  const kitchen = categories(words, queued).find((c) => c.name === "Kitchen")!;
  expect(kitchen.fresh).toHaveLength(kitchen.total - 1);
  const log = [
    { wordId: "a", at: 1, result: "Miss" },
    { wordId: "b", at: 2, result: "Miss" },
    { wordId: "a", at: 3, result: "Target" },
  ] as Attempt[];
  expect(needsPractice(log)).toEqual(["b"]);
  expect(recentlyLearned(log)).toEqual(["a"]);
});

it("restores new fields stripped by a device on an older release", async () => {
  await begin(["wp001"], "Daily");
  await answer("wp001", Date.now());
  await edit("wp001", { example: "My own." });
  const mine = cloudSnapshot(await backup());
  expect(mine.attempts[0].skill).toBe("recognition");
  const older = structuredClone(mine);
  delete older.attempts[0].skill;
  delete older.notebook[0].example;
  older.cards = [];
  const merged = mergeSnapshots(mine, older, mine);
  expect(merged.attempts[0].skill).toBe("recognition");
  expect(merged.notebook[0].example).toBe("My own.");
  // The meaning choice must not turn into a recall card.
  expect(merged.cards).toEqual([]);
});

it("accepts natural wordings of conversation phrases", () => {
  refresh([]);
  const phrases = words.filter(
    (w) => w.id.startsWith("ex") && w.aliases.length,
  );
  expect(phrases).toHaveLength(72);
  for (const w of phrases) {
    expect(grade(w, w.target, [])).toBe("Target");
    for (const alias of w.aliases) {
      expect(grade(w, alias, []), alias).toBe("Alternative");
      // An alternative must not give itself away in the clue.
      for (const clue of [w.definition, w.exampleTemplate, w.zhHint])
        expect(norm(` ${clue} `).includes(` ${norm(alias)} `), alias).toBe(
          false,
        );
    }
  }
  // Phone keyboards type curly apostrophes.
  expect(grade(find("ex199"), "What’s for dinner?", [])).toBe("Target");
});

it("lists only typed answers as recalled", () => {
  const base = { wordId: "wp001", at: 1, result: "Target" } as Attempt;
  expect(recentlyLearned([{ ...base, skill: "recognition" }])).toEqual([]);
  expect(recentlyLearned([{ ...base, skill: "recall" }])).toEqual(["wp001"]);
});

it("keeps the chosen background through a sync with an older release", async () => {
  await db.settings.update("prefs", { background: "sage" });
  const mine = cloudSnapshot(await backup());
  const older = structuredClone(mine);
  delete older.settings[0].background;
  expect(mergeSnapshots(mine, older, mine).settings[0].background).toBe("sage");
});
