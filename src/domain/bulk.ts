import { norm, type Change } from "./core";

export type ImportRow = Pick<
  Change,
  "target" | "definition" | "zhHint" | "type" | "exampleTemplate" | "tags"
>;
type Field = "target" | "definition" | "zhHint" | "type" | "example" | "ignore";

/** A column name is short; a definition or an example is a sentence. */
const label = (value: string) =>
  value.length <= 40 && !/[.!?。！？]$/.test(value);

function header(value: string): Field {
  const key = value.toLowerCase().trim();
  if (!label(key)) return "ignore";
  if (
    /^(word|term|expression|phrase|vocabulary|headword)(\s*\/\s*expression)?$/.test(
      key,
    )
  )
    return "target";
  if (/中文|chinese|mandarin|translation|中文翻譯/.test(key)) return "zhHint";
  if (
    /definition|meaning|explanation|nuance|description|usage|解釋|意思/.test(
      key,
    )
  )
    return "definition";
  if (/example|sentence|例句/.test(key)) return "example";
  if (/part of speech|^pos$|^type$|詞性/.test(key)) return "type";
  return "ignore";
}

function clean(value: string) {
  return value
    .trim()
    .replace(/\*\*|\x60/g, "")
    .trim();
}

/**
 * A list often capitalises every entry. Lower the first letter to match the
 * other words, unless it is a name: more capitals, or one inside its example.
 */
export function plainCase(target: string, example = "") {
  if (!/^\p{Lu}[^\p{Lu}]+$/u.test(target) || /^I\b/.test(target)) return target;
  const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const named = new RegExp("[^.!?\\s]\\s+[\"'“‘]?" + escaped, "u");
  return named.test(example)
    ? target
    : target[0].toLowerCase() + target.slice(1);
}

function template(target: string, example: string) {
  if (example.split("___").length === 2) return example;
  const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(
    "(?<![\\p{L}\\p{N}])" + escaped + "(?![\\p{L}\\p{N}])",
    "iu",
  );
  if (example && pattern.test(example)) return example.replace(pattern, "___");
  return "Which word or expression fits the clue? ___";
}

function wordType(input: string, target: string): Change["type"] {
  const types: Record<string, Change["type"]> = {
    n: "Noun",
    noun: "Noun",
    v: "Verb",
    verb: "Verb",
    adj: "Adjective",
    adjective: "Adjective",
    adv: "Adverb",
    adverb: "Adverb",
    phrase: "Phrase",
    idiom: "Phrase",
  };
  return (
    types[input.toLowerCase().replace(/\./g, "").trim()] ||
    (target.includes(" ") ? "Phrase" : "Other")
  );
}

export function parseVocabulary(input: string) {
  const rows: ImportRow[] = [];
  let ignored = 0;
  let columns: Field[] | null = null;
  let skipTable = false;
  for (const raw of input.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || /^#|^---+$|^\x60\x60\x60/.test(line)) {
      columns = null;
      skipTable = false;
      continue;
    }
    let values: Partial<Record<Field, string>> = {};
    if (line.includes("|") || line.includes("\t")) {
      const cells = line
        .replace(/^\||\|$/g, "")
        .split(line.includes("|") ? /(?<!\\)\|/ : "\t")
        .map(clean);
      if (cells.every((cell) => /^:?-{2,}:?$/.test(cell))) continue;
      const fields = cells.map(header);
      // Only a table's first row can name its columns. A later row may well
      // read "Phrase" and mention an "explanation".
      // Unless it is nothing but column names: a second table's header.
      if (
        (!columns || fields.every((f, i) => f !== "ignore" || !cells[i])) &&
        fields.includes("target") &&
        fields.some((f) => f !== "target" && f !== "ignore")
      ) {
        columns = fields;
        skipTable = false;
        continue;
      }
      if (
        cells.every(label) &&
        /\b(word a|word b|original spelling|correct spelling)\b/i.test(
          cells.join(" "),
        )
      ) {
        skipTable = true;
        continue;
      }
      if (skipTable) {
        ignored++;
        continue;
      }
      const mapping =
        columns ||
        (cells.length >= 3
          ? ["target", "zhHint", "definition", "example", "type"]
          : ["target", "definition"]);
      mapping.forEach((field, i) => {
        if (field !== "ignore") values[field as Field] = cells[i] || "";
      });
    } else {
      // Ordinary text ends the table before it.
      columns = null;
      skipTable = false;
      const match = line.match(
        /^(?:[-*+]\s+|\d+[.)]\s+)?(.+?)\s*(?::\s+|\s+[–—-]\s+)(.+)$/,
      );
      if (
        !match ||
        (!/^[-*+]|^\d+[.)]|^\*\*/.test(line) &&
          match[1].trim().split(/\s+/).length > 6)
      ) {
        ignored++;
        continue;
      }
      values = { target: clean(match[1]), definition: clean(match[2]) };
    }
    const useful = /★/.test(values.target || "");
    const example = values.example || "";
    const target = plainCase(
      (values.target || "").replace(/★/g, "").trim(),
      example,
    );
    const definition =
      values.definition ||
      (example &&
      template(target, example) !==
        "Which word or expression fits the clue? ___"
        ? "Complete the example sentence."
        : "");
    if (
      !target ||
      !definition ||
      target.length > 120 ||
      definition.length > 1000 ||
      (values.zhHint || "").length > 300 ||
      example.length > 500
    ) {
      ignored++;
      continue;
    }
    const row: ImportRow = {
      target,
      definition,
      zhHint: values.zhHint || null,
      type: wordType(values.type || "", target),
      exampleTemplate: template(target, example),
      tags: useful ? ["Useful"] : [],
    };
    const prior = rows.find(
      (r) =>
        norm(r.target) === norm(target) &&
        (norm(r.definition) === norm(definition) ||
          definition === "Complete the example sentence."),
    );
    if (!prior) rows.push(row);
    else {
      if (
        example &&
        row.exampleTemplate !== "Which word or expression fits the clue? ___"
      )
        prior.exampleTemplate = row.exampleTemplate;
      prior.tags = [...new Set([...prior.tags, ...row.tags])];
      ignored++;
    }
  }
  return { rows, ignored };
}
