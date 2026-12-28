import { type Change, curated, editable, type Entry, type Word } from "./core";

const columns = [
  "ID",
  "Word",
  "Category",
  "Type",
  "Tags",
  "Alternatives",
  "Definition",
  "Example",
  "Hint",
  "Saved",
  "Note",
  "My example",
  "IPA",
] as const;
// Spreadsheets run cells that start like a formula, so those get a quote mark.
const risky = /^[\s]*[=+@-]|^[\t\r\n]/;
const quote = (x: string) =>
  '"' + (risky.test(x) ? "'" : "") + x.replaceAll('"', '""') + '"';
const list = (x: string) =>
  x
    .split(";")
    .map((v) => v.trim())
    .filter(Boolean);

export function toCsv(words: Word[], notes: Map<string, Entry>) {
  const rows = words.map((w) => {
    const n = notes.get(w.id);
    return [
      w.id,
      w.target,
      w.topic,
      w.type,
      w.tags.join("; "),
      w.aliases.join("; "),
      w.definition,
      w.exampleTemplate,
      w.zhHint || "",
      String(!!n?.saved),
      n?.note || "",
      n?.example || "",
      w.ipa || "",
    ];
  });
  return (
    "\ufeff" +
    [[...columns], ...rows].map((r) => r.map(quote).join(",")).join("\r\n")
  );
}

export function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false;
  const input = text.replace(/^\ufeff/, "");
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (input[i + 1] === '"') cell += input[++i];
      else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && input[i + 1] === "\n") i++;
      rows.push([...row, cell]);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (quoted) throw new Error("A quoted value is not closed");
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
}

export type CsvRow = {
  word: Change;
  saved: boolean;
  note: string;
  example: string;
};

/** Read a file written by toCsv. Invalid rows are counted, not guessed at. */
export function readWords(text: string) {
  const [head, ...body] = parseCsv(text);
  const at = (name: (typeof columns)[number]) => head?.indexOf(name) ?? -1;
  if (columns.slice(0, 9).some((c) => at(c) < 0))
    throw new Error("This is not a Wordpop CSV export");
  const rows: CsvRow[] = [];
  let invalid = 0;
  for (const cells of body) {
    const get = (name: (typeof columns)[number]) => {
      const value = cells[at(name)] || "";
      return value[0] === "'" && risky.test(value.slice(1))
        ? value.slice(1)
        : value;
    };
    const word = editable.safeParse({
      id: get("ID"),
      target: get("Word"),
      topic: get("Category"),
      type: get("Type"),
      tags: list(get("Tags")),
      aliases: list(get("Alternatives")),
      definition: get("Definition"),
      exampleTemplate: get("Example"),
      zhHint: get("Hint") || null,
      removed: false,
      // Built-in words take theirs from the app.
      ...(!curated.has(get("ID")) && get("IPA") && { ipa: get("IPA") }),
    });
    const note = get("Note"),
      example = get("My example");
    if (!word.success || note.length > 4000 || example.length > 500) invalid++;
    else
      rows.push({
        word: word.data,
        saved: get("Saved") === "true",
        note,
        example,
      });
  }
  return { rows, invalid };
}
