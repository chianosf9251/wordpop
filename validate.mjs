import assert from "node:assert/strict";
import fs from "node:fs";
const read = (p) => JSON.parse(fs.readFileSync("src/" + p + ".json"));
const deck = read("catalog.v1"),
  series = read("series");
assert.equal(deck.length, 100);
assert.equal(series.length, 187);
assert.equal(series.filter((x) => x.tags.includes("Top 20")).length, 20);
for (const a of [deck, series]) {
  assert.equal(new Set(a.map((x) => x.id)).size, a.length);
  assert.equal(new Set(a.map((x) => x.target.toLowerCase())).size, a.length);
  for (const x of a) {
    assert.equal(x.exampleTemplate.split("___").length, 2);
    assert(x.definition && x.target);
  }
}
const groups = Object.values(Object.groupBy(deck, (w) => w.topic));
assert(groups.length === 10 && groups.every((g) => g.length === 10));
for (const [i, w] of deck.entries()) {
  assert.equal(w.id, "wp" + String(i + 1).padStart(3, "0"));
  assert(
    ["Noun", "Phrase", "Verb"].includes(w.type) &&
      w.collocation &&
      w.second &&
      w.acceptedForms.includes(w.target),
  );
  const m = w.media;
  assert(m.author && m.license && m.source && m.description);
  for (const path of [
    m.path,
    m.poster,
    ...(m.kind === "Animation" ? [m.after] : []),
  ]) {
    assert(
      /^media\/wp\d{3}(-[02])?\.(svg|jpg)$/.test(path) &&
        path.startsWith("media/" + w.id),
    );
    assert(fs.statSync("public/" + path).size < 180 * 1024);
  }
}
console.log(
  Object.fromEntries(
    Object.entries(Object.groupBy(deck, (w) => w.media.kind)).map(([k, v]) => [
      k,
      v.length,
    ]),
  ),
  series.length,
  "context cards",
);
