import "fake-indexeddb/auto";
import { it, expect } from "vitest";
import { DateTime } from "luxon";
import {
  day,
  grade,
  find,
  rank,
  almost,
  metrics,
  select,
  schedule,
  eligible,
  diagnostic,
  words,
  type Attempt,
  type Backup,
  defaults,
} from "../src/core";
import { init, act, begin, load, backup, replace, edit, db } from "../src/db";
const timezone = "America/New_York",
  at = DateTime.fromISO("2026-03-07T12:00", { zone: timezone }).toMillis();
const a = {
  timezone,
  at,
  studyDay: day(at, timezone),
  schedulerEligible: true,
  result: "Target",
  wordId: "wp001",
} as Attempt;
it("grades actions, labels, aliases, particles and assistance", () => {
  expect(grade(find("wp001"), "THE COLANDER!", [])).toBe("Target");
  expect(grade(find("wp015"), "wringing-out", [])).toBe("Target");
  expect(grade(find("wp015"), "wring", [])).toBe("Miss");
  expect(grade(find("wp059"), "go", [])).toBe("Miss");
  expect(grade(find("wp026"), "hex key", [])).toBe("Alternative");
  expect(grade(find("wp026"), "hex key", ["中文"])).toBe("Assisted");
  expect(grade(find("wp026"), "hex key", [], true)).toBe("Skip");
  expect(almost("colandr", "colander")).toBe(true);
});
it("searches literally across languages and fields", () => {
  expect(rank(find("wp013"), "畚箕")).toBeLessThan(4);
  expect(rank(find("wp026"), "hex-key")).toBe(2);
  expect(rank(find("wp001"), "[.*")).toBe(4);
  expect(rank(find("wp001"), "drain pasta")).toBe(3);
});
it("uses wall dates and guards same-day advances", () => {
  const c = schedule(undefined, a, true);
  expect(c.dueAt - at).toBe(23 * 3600000);
  expect(day(at, "Asia/Taipei")).not.toBe(a.studyDay);
  const lost = schedule(c, { ...a, result: "Miss" }, false);
  expect(lost.lapses).toBe(1);
  expect(lost.dueAt - at).toBe(600000);
  expect(schedule(lost, a, false).stage).toBe(0);
  expect(eligible("Retry", at)).toBe(false);
  expect(eligible("Daily", at, c)).toBe(false);
});
it("counts daily activity and streak separately from first attempts", () => {
  const m = metrics(
    [
      a,
      a,
      { ...a, studyDay: "2026-03-08" },
      { ...a, wordId: "wp002", studyDay: "2026-03-09", result: "Skip" },
    ],
    "2026-03-09",
  );
  expect([m.count, m.first.length, m.streak]).toEqual([0, 3, 2]);
});
it("rotates fresh topics without duplicates", () => {
  expect(select([], new Map(), [], at, 10, "Daily")).toEqual([]);
  expect(
    new Set(
      select(words.slice(0, 100), new Map(), [], at, 10, "Daily").map(
        (id) => find(id).topic,
      ),
    ).size,
  ).toBe(10);
});
it("commits once, resumes feedback and rejects destructive malformed imports", async () => {
  await init();
  await begin(diagnostic, "Daily", true);
  const s = (await load()).s!;
  const check = () =>
    act(s, { kind: "check", answer: "colander", skip: false, elapsed: 75 }, at);
  expect(
    (await Promise.allSettled([check(), check()])).filter(
      (x) => x.status === "fulfilled",
    ),
  ).toHaveLength(1);
  await edit("wp001", { note: "test" });
  db.close();
  await db.open();
  expect((await load()).s?.phase).toBe("feedback");
  const b = await backup();
  expect(() => replace({ ...b, schemaVersion: 9 })).toThrow();
  expect(() => replace({ ...b, cards: [...b.cards, ...b.cards] })).toThrow();
  expect((await load()).attempts).toHaveLength(1);
  await replace();
  await replace(b);
  expect((await load()).notes.get("wp001")?.note).toBe("test");
  expect((await backup()).cards).toEqual(b.cards);
});

import { parseVocabulary } from "../src/bulk";
import { importWords } from "../src/db";
it("parses GPT tables and lists, skips comparison tables and templates examples", () => {
  const { rows } = parseVocabulary(
    [
      "# House of Cards",
      "| Term | 中文 | Explanation | Example |",
      "| --- | --- | --- | --- |",
      "| ★ leverage | 籌碼 | an advantage | We have leverage. |",
      "| caucus | 黨團 | a group of legislators | |",
      "| Word A | Word B | Key difference |",
      "| Adamant | Determined | Different |",
      "## More",
      "- **run into** — meet unexpectedly",
    ].join("\n"),
  );
  expect(rows.map((r) => r.target)).toEqual(["leverage", "caucus", "run into"]);
  expect(rows[0].exampleTemplate).toBe("We have ___.");
  expect(rows[0].tags).toEqual(["Useful"]);
  expect(rows[1].zhHint).toBe("黨團");
});
it("imports atomically, skips repeated entries and keeps separate categories", async () => {
  await init();
  const row = parseVocabulary("- test vocabulary — a dummy definition").rows[0];
  const make = (topic: string) => ({
    ...row,
    id: crypto.randomUUID(),
    topic,
    aliases: [],
    removed: false,
  });
  const first = make("Import test");
  expect(await importWords([first, make("Import test")])).toEqual({
    added: 1,
    duplicates: 1,
  });
  expect(await importWords([make("Other category")])).toEqual({
    added: 1,
    duplicates: 0,
  });
  await load();
  expect(words.filter((w) => w.target === row.target)).toHaveLength(2);
  const saved = await backup();
  expect(saved.settings[0].changes?.some((c) => c.id === first.id)).toBe(true);
});

import { cloudSnapshot, mergeSnapshots } from "../src/sync-merge";
it("merges cloud changes and offline attempts without overwriting independent device edits", async () => {
  const make = (): Backup => ({
    schemaVersion: 1 as const,
    catalogVersion: 1 as const,
    exportedAt: 0,
    settings: [{ ...defaults, changes: [] }],
    sessions: [],
    attempts: [],
    cards: [],
    notebook: [],
  });
  const base = make();
  const l = structuredClone(base) as Backup;
  const r = structuredClone(base) as Backup;
  const note = {
    wordId: "wp001",
    saved: false,
    note: "",
    ambiguous: false,
    updatedAt: 1,
  };
  const baseline = { ...base, notebook: [note] };
  l.notebook = [{ ...note, saved: true, updatedAt: 2 }];
  r.notebook = [{ ...note, note: "From another device", updatedAt: 3 }];
  const change = (target: string) => ({
    id: crypto.randomUUID(),
    target,
    definition: "definition",
    type: "Other" as const,
    topic: "Cloud",
    tags: [],
    aliases: [],
    zhHint: null,
    exampleTemplate: "___",
    removed: false,
  });
  l.settings[0].changes = [change("local")];
  r.settings[0].changes = [change("remote")];
  const attemptFor = (wordId: string, timestamp: number) => {
    const sessionId = crypto.randomUUID();
    const event = {
      ...a,
      id: crypto.randomUUID(),
      wordId,
      sessionId,
      position: 0,
      tryNo: 1,
      at: timestamp,
      studyDay: day(timestamp, timezone),
      hintKinds: [],
      elapsedActiveMs: 100,
      mode: "Daily" as const,
      catalogVersion: 1 as const,
      gradingVersion: 1 as const,
    };
    const session = {
      id: sessionId,
      ids: [wordId],
      position: 0,
      mode: "Daily" as const,
      phase: "feedback" as const,
      status: "closed" as const,
      hints: [],
      startedAt: timestamp,
      updatedAt: timestamp,
      diagnostic: false,
    };
    return { event, session };
  };
  const first = attemptFor("wp001", at),
    second = attemptFor("wp002", at + 1000);
  l.attempts = [first.event];
  l.sessions = [first.session];
  r.attempts = [second.event];
  r.sessions = [second.session];
  const merged = mergeSnapshots(cloudSnapshot(l), cloudSnapshot(r), baseline);
  expect(merged.settings[0].changes).toHaveLength(2);
  expect(merged.notebook[0]).toMatchObject({
    saved: true,
    note: "From another device",
  });
  expect(merged.attempts).toHaveLength(2);
  expect(merged.cards).toHaveLength(2);
  expect(merged.sessions.every((s) => s.status === "closed")).toBe(true);
});
