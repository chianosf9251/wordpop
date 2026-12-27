import { expect, test } from "vitest";
import scenes from "../src/content/conversations.json";
import { find, norm, words } from "../src/domain/core";
import { answer, fits, initials, parse } from "../src/domain/conversation";

const lines = (s: (typeof scenes)[number]) =>
  s.turns.map(([, text]) => parse(String(text)));

test("every seeded word is spoken in a scene of its topic", () => {
  const used = new Set<string>();
  for (const s of scenes) {
    for (const l of lines(s)) {
      if (!l.blank) continue;
      expect(find(l.blank.id), s.id + " " + l.blank.id).toBeDefined();
      expect(find(l.blank.id).topic, l.blank.id).toBe(s.topic);
      used.add(l.blank.id);
    }
  }
  const missing = words
    .filter((w) => /^(wp|ex|hc)/.test(w.id) && !used.has(w.id))
    .map((w) => w.id);
  expect(missing).toEqual([]);
  expect(new Set(scenes.map((s) => s.id)).size).toBe(scenes.length);
});

test("nothing shown in a scene gives away an accepted answer", () => {
  const leaks: string[] = [];
  for (const s of scenes) {
    const text = [
      s.title,
      s.setting,
      ...lines(s).map((l) => l.before + " " + l.after),
    ]
      .map(norm)
      .join(" | ");
    for (const l of lines(s)) {
      if (!l.blank) continue;
      const word = find(l.blank.id);
      const accepted = [
        answer(l, word),
        ...l.blank.also,
        ...(l.blank.form ? [] : word.aliases),
      ].map(norm);
      for (const said of accepted) {
        const escaped = said.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        if (new RegExp("(?<!\\w)" + escaped + "(?!\\w)").test(text))
          leaks.push(s.id + " " + l.blank.id + ": " + said);
      }
    }
  }
  expect(leaks).toEqual([]);
});

test("accepts the word or another wording, not a different word", () => {
  const line = parse("Please {wp010} the counter.");
  const word = find("wp010");
  expect(fits("Wipe down", line, word)).toBe(true);
  expect(fits("wipe off", line, word)).toBe(true);
  expect(fits("clean", line, word)).toBe(false);
});

test("takes other wordings, contractions and politeness", () => {
  const word = find("ex183");
  const line = parse("Oh, {ex183|no problem}.");
  expect(fits("No problem", line, word)).toBe(true);
  const sign = parse("{ex240} for it?");
  expect(fits("do I need to sign, please", sign, find("ex240"))).toBe(true);
  expect(fits("I am down", parse("Sure, {ex181}."), find("ex181"))).toBe(true);
});

test("accepts the same question asked another way", () => {
  const scene = scenes.find((s) => s.id === "dinner-at-a-new-place")!;
  const line = lines(scene).find((l) => l.blank?.id === "ex243")!;
  for (const said of [
    "Do you have any recommendations",
    "What are your recommendations?",
  ])
    expect(fits(said, line, find("ex243")), said).toBe(true);
});

test("hints the first letter of every word", () => {
  expect(initials("What's for dinner")).toBe("W____ f__ d_____");
  expect(initials("I'll pass")).toBe("I__ p___");
});
