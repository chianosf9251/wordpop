import { type Card, state } from "./core";

export const statuses = [
  "Newly discovered",
  "Learning",
  "Familiar",
  "Actively mastered",
  "Needs review",
];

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
