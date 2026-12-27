import { type Card, state } from "./core";

export const statuses = [
  "Newly discovered",
  "Learning",
  "Familiar",
  "Actively mastered",
  "Needs review",
];

/** When a word marked by hand comes up again; a new word has no date. */
const wait: Record<string, number> = {
  Learning: 1,
  Familiar: 11,
  "Actively mastered": 46,
};
export const dueAfter = (status: string, now: number) =>
  wait[status] ? now + wait[status] * 86_400_000 : 0;

export function status(recall?: Card, recognition?: Card) {
  if (!recall && !recognition) return "Newly discovered";
  if (state(recall) === "Mastered") return "Actively mastered";
  const cards = [recall, recognition].filter((c): c is Card => !!c);
  return cards.some((c) => !c.stage) ? "Learning" : "Familiar";
}

export const source = (id: string) =>
  id.startsWith("wp") || id.startsWith("ex")
    ? "Everyday"
    : id.startsWith("hc")
      ? "House of Cards"
      : "Added by me";
