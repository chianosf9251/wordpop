import { norm, type Word } from "./core";

/** A line of dialogue, with at most one word left for the learner. */
export type Line = {
  before: string;
  blank?: { id: string; form?: string; also: string[] };
  after: string;
};

/**
 * "I'll {wp006} it" leaves the word's own spelling and "{wp088:limp}" another;
 * "{wp006|shred}" also accepts what follows each bar.
 */
export function parse(text: string): Line {
  const found = /\{(\w+)(?::([^}|]+))?((?:\|[^}|]+)*)\}/.exec(text);
  if (!found) return { before: text, after: "" };
  return {
    before: text.slice(0, found.index),
    blank: {
      id: found[1],
      form: found[2],
      also: found[3].split("|").filter(Boolean),
    },
    after: text.slice(found.index + found[0].length),
  };
}

/** The words as they appear in the sentence. */
export function answer(line: Line, word: Word) {
  const form = line.blank?.form || word.target;
  return /(^|[.!?:]\s+)$/.test(line.before)
    ? form[0].toUpperCase() + form.slice(1)
    : form;
}

/** "I am" and "I'm", or an added "please", are the same answer. */
const loose = (s: string) =>
  norm(s)
    .replace(/\bcan't\b/g, "cannot")
    .replace(/\bwon't\b/g, "will not")
    .replace(/n't\b/g, " not")
    .replace(/'m\b/g, " am")
    .replace(/'re\b/g, " are")
    .replace(/'ll\b/g, " will")
    .replace(/'ve\b/g, " have")
    .replace(/\b(it|that|what|there|let)'s\b/g, (_, w) =>
      w === "let" ? "let us" : w + " is",
    )
    .replace(/[,']/g, "")
    .replace(/\bplease\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** The script's wording, or another listed one that fits the sentence. */
export function fits(input: string, line: Line, word: Word) {
  const listed = [
    answer(line, word),
    ...(line.blank?.also || []),
    // The word's own alternatives use its listed form.
    ...(line.blank?.form ? [] : word.aliases),
  ];
  return listed.map(loose).includes(loose(input));
}

/** Each word's first letter, with a mark for every letter left to recall. */
export const initials = (said: string) =>
  said.replace(/(\p{L})([\p{L}'’]*)/gu, (_, first, rest: string) => {
    return first + "_".repeat(rest.replace(/['’]/g, "").length);
  });
