/** Finds the words worth pointing at inside a paragraph of a book. */
export type Segment = string | { text: string; term: string };

const vowel = /[aeiou]/;
/** Regular endings only: "shrug" gives "shrugged", "endure" gives "enduring". */
function inflect(word: string) {
  const forms = [word, word + "s", word + "es", word + "ed", word + "ing"];
  forms.push(word + "d", word + "ly");
  if (word.endsWith("e"))
    forms.push(word.slice(0, -1) + "ing", word.slice(0, -1) + "y");
  if (word.endsWith("y"))
    forms.push(word.slice(0, -1) + "ies", word.slice(0, -1) + "ied");
  const [a, b, c] = word.slice(-3);
  if (c && !vowel.test(a) && vowel.test(b) && !/[aeiouwxy]/.test(c))
    forms.push(word + c + "ed", word + c + "ing");
  return forms;
}

/** Surface form to term. A phrase may inflect its first or last word. */
export function lexicon(terms: string[]) {
  const forms = new Map<string, string>();
  for (const term of terms) {
    const parts = term.toLowerCase().split(" ");
    const variants = [parts.join(" ")];
    for (const i of new Set([0, parts.length - 1]))
      for (const f of inflect(parts[i]))
        variants.push(parts.map((p, j) => (j === i ? f : p)).join(" "));
    for (const v of variants) if (!forms.has(v)) forms.set(v, term);
  }
  // An exact term always means itself, whatever another term inflects to.
  for (const term of terms) forms.set(term.toLowerCase(), term);
  return forms;
}

export function matcher(forms: Map<string, string>) {
  const escaped = [...forms.keys()]
    .sort((a, b) => b.length - a.length)
    .map((f) => f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(
    `(?<![\\p{L}-])(?:${escaped.join("|") || "(?!)"})(?![\\p{L}-])`,
    "giu",
  );
}

export function segments(
  text: string,
  forms: Map<string, string>,
  pattern: RegExp,
) {
  const out: Segment[] = [];
  let at = 0;
  for (const m of text.matchAll(pattern)) {
    if (m.index > at) out.push(text.slice(at, m.index));
    out.push({ text: m[0], term: forms.get(m[0].toLowerCase())! });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

/** The sentence around a match, with the match blanked out, for a new card. */
export function cloze(paragraph: string, word: string, limit = 400) {
  const sentence =
    paragraph
      .replace(/\n/g, " ")
      .split(/(?<=[.!?]["”’]?)\s+/)
      .find((s) => s.includes(word)) || word;
  const at = sentence.indexOf(word);
  const before = sentence.slice(0, at).replace(/___+/g, "—");
  const after = sentence.slice(at + word.length).replace(/___+/g, "—");
  const template = before + "___" + after;
  return template.length <= limit ? template : "___";
}
