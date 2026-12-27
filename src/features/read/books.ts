export type Book = {
  id: string;
  title: string;
  author: string;
  level: string;
  source: string;
  chapters: { title: string; paragraphs: string[] }[];
};

export const shelf = [
  {
    id: "daddy-long-legs",
    title: "Daddy-Long-Legs",
    author: "Jean Webster",
    about: "A college student writes home. Campus and everyday life.",
    level: "Easier",
    topic: "Campus and study",
  },
  {
    id: "pygmalion",
    title: "Pygmalion",
    author: "Bernard Shaw",
    about: "A play about how people speak, and what it says about them.",
    level: "Spoken English",
    topic: "Restaurants and coffee",
  },
  {
    id: "democracy",
    title: "Democracy",
    author: "Henry Adams",
    about: "Power and ambition in Washington. Matches your politics words.",
    level: "Harder",
    topic: "Political institutions and positions",
  },
];

// Each book is its own file, loaded when opened and cached for offline use.
const files = import.meta.glob<{ default: Book }>("../../content/books/*.json");
export const loadBook = async (id: string) =>
  (await files[`../../content/books/${id}.json`]()).default;
