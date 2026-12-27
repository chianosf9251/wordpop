import { type Word } from "./core";

export const example = (w: Word) =>
  w.exampleTemplate.replace("___", (_, at) =>
    at ? w.target : w.target[0].toUpperCase() + w.target.slice(1),
  );
