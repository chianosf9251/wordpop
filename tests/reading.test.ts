import { expect, test } from "vitest";
import { cloze, lexicon, matcher, segments } from "../src/domain/reading";

test("finds inflected words and phrases, not fragments", () => {
  const forms = lexicon(["shrug", "endure", "pick up", "tin"]);
  const found = segments(
    "She shrugged, enduring it, and picked up the tinsel.",
    forms,
    matcher(forms),
  ).flatMap((s) => (typeof s === "string" ? [] : [s.text + "=" + s.term]));
  expect(found).toEqual([
    "shrugged=shrug",
    "enduring=endure",
    "picked up=pick up",
  ]);
});

test("blanks the word in its own sentence", () => {
  expect(cloze("He sat. She shrugged at him. Then left.", "shrugged")).toBe(
    "She ___ at him.",
  );
});
