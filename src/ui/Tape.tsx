import { type CSSProperties } from "react";

// One color for each part of the day, the same on every screen.
const tones: Record<string, string> = {
  Kitchen: "food",
  "Food and dining": "food",
  "Restaurants and coffee": "food",
  "Laundry and cleaning": "home",
  "Apartment repairs": "home",
  "Household activities": "home",
  "Groceries and errands": "out",
  "Transit and streets": "out",
  "Travel and luggage": "out",
  "Clothing and movement": "out",
  "Campus and study": "work",
  "University life": "work",
  "Research and lab talk": "work",
  "Desk and devices": "work",
  "Workplace communication": "work",
};

/** The topics the learner meets in an ordinary day, in Home's order. */
export const daily = [
  "Kitchen",
  "Restaurants and coffee",
  "Groceries and errands",
  "Laundry and cleaning",
  "Apartment repairs",
  "Transit and streets",
  "Campus and study",
  "Research and lab talk",
  "Desk and devices",
  "Travel and luggage",
  "Clothing and movement",
  "Conversational expressions",
];

/** The parts of the day, by the fabric that marks them. */
export const parts = [
  { tone: "food", name: "Food (red)" },
  { tone: "home", name: "Home (teal)" },
  { tone: "out", name: "Out and about (yellow)" },
  { tone: "work", name: "Work and study (purple)" },
  { tone: "other", name: "Everything else (green)" },
];

export const toneOf = (topic: string) => tones[topic] || "other";

/** The fabric a topic is cut from: its color and print. */
export const fabric = (topic: string) => {
  const name = toneOf(topic);
  return {
    "data-fabric": name,
    style: { "--tape": `var(--tone-${name})` } as CSSProperties,
  };
};

/** A strip of that fabric naming a topic. */
export const Tape = ({ topic }: { topic: string }) => (
  <span className="tape" {...fabric(topic)}>
    {topic}
  </span>
);
