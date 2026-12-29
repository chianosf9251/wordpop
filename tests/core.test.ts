import "fake-indexeddb/auto";
import { it, expect, vi } from "vitest";
import { DateTime } from "luxon";
import {
  day,
  grade,
  find,
  rank,
  almost,
  metrics,
  select,
  eligible,
  state,
  diagnostic,
  words,
  norm,
  type Attempt,
  type Backup,
  defaults,
  refresh,
  editable,
  keptIpa,
  UNDATED,
  targets,
  studied,
} from "../src/domain/core";
import { readWords, toCsv } from "../src/domain/csv";
import { replay, schedule, SCHEDULER } from "../src/domain/scheduling";
import {
  init,
  act,
  begin,
  load,
  backup,
  replace,
  edit,
  db,
} from "../src/data/db";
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
it("schedules by rating with FSRS", () => {
  const days = (c: { dueAt: number }) => (c.dueAt - at) / 86400000;
  const good = schedule(undefined, a, true);
  const hard = schedule(undefined, { ...a, result: "Assisted" }, true);
  const easy = schedule(undefined, { ...a, easy: true }, true);
  expect(days(good)).toBe(2);
  expect(days(hard)).toBeLessThan(days(good));
  expect(days(easy)).toBeGreaterThan(days(good));
  const lost = schedule(good, { ...a, at: good.dueAt, result: "Miss" }, true);
  expect(lost.lapses).toBe(1);
  expect(lost.dueAt - good.dueAt).toBe(600000);
  expect(lost.stage).toBe(0);
  expect(eligible("Retry", at)).toBe(false);
  expect(eligible("Daily", at, good)).toBe(false);
  expect(day(at, "Asia/Taipei")).not.toBe(a.studyDay);
});
it("leaves memory unchanged for a valid alternative", () => {
  const good = schedule(undefined, a, true);
  const other = schedule(
    good,
    { ...a, at: good.dueAt, result: "Alternative" },
    true,
  );
  expect(other.stability).toBe(good.stability);
  expect(other.dueAt - good.dueAt).toBe(600000);
  const unseen = schedule(undefined, { ...a, result: "Alternative" }, true);
  expect(state(unseen)).toBe("Learning");
  expect(schedule(unseen, a, false).stability).toBe(good.stability);
});
it("reaches mastered only through spaced unaided recall", () => {
  let c = schedule(undefined, a, true);
  expect(state(c)).toBe("Review");
  while (c.stability! < 30) c = schedule(c, { ...a, at: c.dueAt }, true);
  expect(state(c)).toBe("Mastered");
  expect(
    state(schedule(c, { ...a, at: c.dueAt, result: "Assisted" }, true)),
  ).toBe("Review");
});
it("replays a log identically in any order, one skill at a time", () => {
  const log = (["Target", "Miss", "Target", "Assisted"] as const).map(
    (result, i) => ({
      ...a,
      id: String(i),
      at: at + i * 5 * 86400000,
      studyDay: day(at + i * 5 * 86400000, timezone),
      result,
    }),
  );
  let step;
  for (const x of log) step = schedule(step, x, true);
  expect(replay([...log].reverse()).get("wp001")).toEqual(step);
  expect(replay(log, "recognition").size).toBe(0);
  const mixed = [...log, { ...log[0], id: "r", skill: "recognition" as const }];
  expect(replay(mixed).get("wp001")).toEqual(step);
  expect(replay(mixed, "recognition").get("wp001")!.reps).toBe(1);
});
it("rebuilds cards saved by the old intervals, and keeps FSRS fields", async () => {
  await replace();
  await init();
  await begin(["wp001", "wp002"], "Custom");
  let s = (await load()).s!;
  await act(
    s,
    { kind: "check", answer: "colander", skip: false, elapsed: 1 },
    at,
  );
  const stored = (await db.cards.get("wp001"))!;
  expect(stored.scheduler).toBe(SCHEDULER);
  expect(replay((await load()).attempts).get("wp001")).toEqual(stored);
  // A backup round trip must not strip the memory state.
  await replace(await backup());
  expect(await db.cards.get("wp001")).toEqual(stored);
  const { scheduler, stability, difficulty, state: _s, ...old } = stored;
  await db.cards.put({ ...old, stage: 1, dueAt: at + 1 });
  await init();
  expect(await db.cards.get("wp001")).toEqual(stored);
  await replace();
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
  expect([m.fresh + m.reviewed, m.first.length, m.streak]).toEqual([0, 3, 2]);
});
it("rotates fresh topics without duplicates", () => {
  expect(
    select([], new Map(), [], at, { fresh: 10, review: 20 }, "Daily"),
  ).toEqual([]);
  expect(
    new Set(
      select(
        words.slice(0, 100),
        new Map(),
        [],
        at,
        { fresh: 10, review: 20 },
        "Daily",
      ).map((id) => find(id).topic),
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

import { parseVocabulary, plainCase } from "../src/domain/bulk";
import { importWords, lowerImports } from "../src/data/db";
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

import { cloudSnapshot, mergeSnapshots } from "../src/data/sync-merge";
import { cloud, resetBrowser, synchronize } from "../src/data/cloud";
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

it("reset clears this browser without deleting the cloud copy", async () => {
  await replace();
  await init();
  await edit("wp001", { note: "keep me" });
  const remote = cloudSnapshot(await backup());
  await db.syncMeta.put({ id: "account", owner: "me", baseline: remote });
  let session: unknown = { user: { id: "me" } };
  vi.spyOn(cloud.auth, "getSession").mockImplementation(
    async () => ({ data: { session }, error: null }) as never,
  );
  const signOut = vi
    .spyOn(cloud.auth, "signOut")
    .mockImplementation(async () => {
      session = null;
      return { error: null };
    });
  // Hold a sync at its cloud read while the reset is requested.
  let respond!: () => void;
  const response = new Promise<void>((resolve) => (respond = resolve));
  const update = vi.fn();
  const query = {
    select: () => query,
    eq: () => query,
    update,
    maybeSingle: async () => {
      await response;
      return { data: { revision: 1, snapshot: remote }, error: null };
    },
  };
  vi.spyOn(cloud, "from").mockReturnValue(query as never);
  const syncing = synchronize("me");
  const resetting = resetBrowser();
  respond();
  await Promise.all([syncing, resetting]);
  expect(signOut).toHaveBeenCalledWith({ scope: "local" });
  expect(update).not.toHaveBeenCalled();
  expect(await db.notebook.count()).toBe(0);
  expect(await db.syncMeta.count()).toBe(0);
  // Signing in again merges without a baseline, so the cloud data returns.
  const merged = mergeSnapshots(cloudSnapshot(await backup()), remote);
  expect(merged.notebook[0].note).toBe("keep me");
  vi.restoreAllMocks();
});

it("keeps a status set by hand through replay, and practice builds on it", () => {
  const plan = {
    status: "Actively mastered" as const,
    dueAt: 5_000,
    at: 1_000,
  };
  const plans = new Map([["wp001", [plan]]]);
  const set = replay([], "recall", plans).get("wp001")!;
  expect([state(set), set.dueAt]).toEqual(["Mastered", 5_000]);
  const miss = {
    id: crypto.randomUUID(),
    wordId: "wp001",
    sessionId: crypto.randomUUID(),
    position: 0,
    tryNo: 1,
    at: 2_000,
    studyDay: "1970-01-01",
    timezone: "UTC",
    result: "Miss" as const,
    hintKinds: [],
    elapsedActiveMs: null,
    mode: "Daily" as const,
    schedulerEligible: true,
    catalogVersion: 1 as const,
    gradingVersion: 1 as const,
  };
  expect(state(replay([miss], "recall", plans).get("wp001"))).toBe("Learning");
  // An answer from before the change does not undo it.
  const earlier = { ...miss, at: 500 };
  expect(state(replay([earlier], "recall", plans).get("wp001"))).toBe(
    "Mastered",
  );
  const fresh = new Map([
    ["wp001", [{ ...plan, status: "Newly discovered" as const }]],
  ]);
  expect(replay([earlier], "recall", fresh).size).toBe(0);
});

it("keeps every change by hand, so a later one does not undo an earlier", () => {
  const reset = { status: "Newly discovered" as const, dueAt: 0, at: 2_000 };
  const again = { status: "Learning" as const, dueAt: 9_000, at: 3_000 };
  const before = { ...a, id: crypto.randomUUID(), at: 1_000 };
  const card = replay(
    [before],
    "recall",
    new Map([["wp001", [again, reset]]]),
  ).get("wp001")!;
  // The answer from before the reset is not counted again.
  expect([state(card), card.firstCount]).toEqual(["Learning", 0]);
});

it("syncs to the latest change by hand, whichever entry was edited last", async () => {
  await init();
  const base = await backup();
  const note = { wordId: "wp001", saved: false, note: "", ambiguous: false };
  const older = { status: "Learning" as const, dueAt: 5_000, at: 1_000 };
  const newer = { status: "Familiar" as const, dueAt: 9_000, at: 2_000 };
  const merged = mergeSnapshots(
    { ...base, notebook: [{ ...note, plan: [older], updatedAt: 9_000 }] },
    { ...base, notebook: [{ ...note, plan: newer, updatedAt: 3_000 }] },
    base,
  );
  expect(merged.notebook[0].plan).toEqual([older, newer]);
  expect(merged.cards.find((c) => c.wordId === "wp001")?.dueAt).toBe(9_000);
});

it("never shows an accepted answer inside a description", () => {
  const leaks = words.filter((w) =>
    [...w.acceptedForms, ...w.aliases].some((t) =>
      (" " + norm(w.definition) + " ").includes(" " + norm(t) + " "),
    ),
  );
  expect(leaks.map((w) => w.id + " " + w.target)).toEqual([]);
});

it("reads a row as data even when it sounds like a header", () => {
  const { rows } = parseVocabulary(
    [
      "| Word | Type | English definition | 中文 | Example |",
      "| --- | --- | --- | --- | --- |",
      "| Cook up | Phrase | To invent an excuse. | 編造 | They tried to cook up an explanation. |",
      "| Parole | Noun | Release before a sentence is completed. | 假釋 | He got parole. |",
    ].join("\n"),
  );
  expect(rows.map((r) => [r.target, r.type, r.zhHint])).toEqual([
    ["cook up", "Phrase", "編造"],
    ["parole", "Noun", "假釋"],
  ]);
});

it("lowercases list entries, keeping names and sentences with I", () => {
  expect(plainCase("Silver lining", "The silver lining was clear.")).toBe(
    "silver lining",
  );
  expect(plainCase("Samarium", "Samarium is used in magnets.")).toBe(
    "samarium",
  );
  expect(plainCase("Monday", "See you on Monday.")).toBe("Monday");
  expect(plainCase("PAC")).toBe("PAC");
  expect(plainCase("House Speaker")).toBe("House Speaker");
  expect(plainCase("I'm down")).toBe("I'm down");
});

it("lowercases words that were imported with capitals, once", async () => {
  await init();
  const row = parseVocabulary("- dummy — a dummy definition").rows[0];
  const own = {
    ...row,
    target: "Stockpile dummy",
    id: crypto.randomUUID(),
    topic: "Case test",
    aliases: [],
    removed: false,
  };
  await importWords([own]);
  await lowerImports();
  const prefs = await db.settings.get("prefs");
  expect(prefs?.changes?.find((c) => c.id === own.id)?.target).toBe(
    "stockpile dummy",
  );
});

it("dates a word that has no date", () => {
  refresh([]);
  expect(words.every((w) => w.addedAt === UNDATED)).toBe(true);
});

it("counts a day's new words apart from its reviews", () => {
  const tried = (wordId: string, studyDay: string) =>
    ({ wordId, studyDay, result: "Target" }) as Attempt;
  const day = metrics(
    [
      tried("a", "2026-12-27"),
      tried("a", "2026-12-28"),
      tried("b", "2026-12-28"),
      tried("b", "2026-12-28"),
    ],
    "2026-12-28",
  );
  expect([day.fresh, day.reviewed]).toEqual([1, 1]);
  expect(targets({})).toEqual({ fresh: 10, review: 20 });
});

it("splits every day into new words and reviews, right or wrong", () => {
  const tried = (wordId: string, studyDay: string, result: string) =>
    ({ wordId, studyDay, result, at: 10 }) as Attempt;
  const days = studied([
    tried("a", "2026-12-27", "Miss"),
    tried("a", "2026-12-28", "Target"),
    tried("b", "2026-12-28", "Miss"),
    tried("c", "2026-12-28", "Skip"),
  ]);
  expect(days.get("2026-12-27")).toEqual({ fresh: ["a"], reviewed: [] });
  expect(days.get("2026-12-28")).toEqual({ fresh: ["b"], reviewed: ["a"] });
});

it("dates a built-in word wherever it is read", () => {
  refresh([]);
  expect(find(words[0].id).addedAt).toBe(UNDATED);
});
it("counts a skipped or hand-marked word as a review", () => {
  const tried = (wordId: string, studyDay: string, result = "Target") =>
    ({ wordId, studyDay, result, at: 10 }) as Attempt;
  const marked = (wordId: string, at: number) => ({
    wordId,
    saved: false,
    note: "",
    ambiguous: false,
    updatedAt: at,
    plan: { status: "Familiar" as const, dueAt: 0, at },
  });
  const day = metrics(
    [
      tried("skipped", "2026-12-27", "Skip"),
      tried("skipped", "2026-12-28"),
      tried("marked", "2026-12-28"),
      tried("later", "2026-12-28"),
    ],
    "2026-12-28",
    [marked("marked", 5), marked("later", 20)],
  );
  expect([day.fresh, day.reviewed]).toEqual([1, 2]);
});
it("reads a second table that follows without a blank line", () => {
  const { rows } = parseVocabulary(
    [
      "| Word | Meaning |",
      "| --- | --- |",
      "| caucus | a group of legislators |",
      "| Word | Meaning |",
      "| --- | --- |",
      "| quorum | the fewest members who can vote |",
    ].join("\n"),
  );
  expect(rows.map((r) => r.target)).toEqual(["caucus", "quorum"]);
});

it("syncs after the app moves to another Supabase project", async () => {
  await replace();
  await init();
  await edit("wp001", { note: "keep me" });
  // Left by the old project: another account ID and no project.
  await db.syncMeta.put({ id: "account", owner: "old-account" });
  vi.spyOn(cloud.auth, "getSession").mockImplementation(
    async () =>
      ({ data: { session: { user: { id: "me" } } }, error: null }) as never,
  );
  const insert = vi.fn();
  const query = {
    select: () => query,
    eq: () => query,
    insert: (row: unknown) => {
      insert(row);
      return query;
    },
    maybeSingle: async () => ({
      data: insert.mock.calls.length ? { revision: 1 } : null,
      error: null,
    }),
  };
  vi.spyOn(cloud, "from").mockReturnValue(query as never);
  await synchronize("me");
  expect(insert.mock.calls[0][0].snapshot.notebook[0].note).toBe("keep me");
  expect((await db.syncMeta.get("account"))?.owner).toBe("me");
  // Once linked to this project, a second account is still refused.
  await expect(synchronize("someone-else")).rejects.toThrow("linked");
  vi.restoreAllMocks();
});

it("every built-in word has a pronunciation, and your own keep theirs", () => {
  refresh([]);
  expect(words.filter((w) => !/^\/.+\/$/.test(w.ipa ?? ""))).toEqual([]);
  const id = crypto.randomUUID();
  refresh([
    editable.parse({
      id,
      target: "gasket",
      topic: "Home",
      type: "Noun",
      definition: "A rubber seal",
      zhHint: null,
      aliases: [],
      tags: [],
      exampleTemplate: "Replace the ___.",
      removed: false,
      ipa: "/ˈɡæskɪt/",
    }),
  ]);
  expect(find(id).ipa).toBe("/ˈɡæskɪt/");
  refresh([]);
});

it("keeps a pronunciation through a change of capitals", () => {
  refresh([]);
  const builtIn = words.find((w) => w.id === "wp001")!;
  const change = (id: string, target: string, ipa?: string) =>
    editable.parse({
      id,
      target,
      topic: "Home",
      type: "Noun",
      definition: "A rubber seal",
      zhHint: null,
      aliases: [],
      tags: [],
      exampleTemplate: "Replace the ___.",
      removed: false,
      ...(ipa && { ipa }),
    });
  refresh([change("wp001", "Colander")]);
  expect(find("wp001")).toMatchObject({
    ipa: builtIn.ipa,
    media: builtIn.media,
  });
  const id = crypto.randomUUID();
  refresh([change(id, "gasket", "/ˈɡæskɪt/")]);
  expect(keptIpa(find(id), "Gasket")).toEqual({ ipa: "/ˈɡæskɪt/" });
  expect(keptIpa(find(id), "washer")).toEqual({});
  // A built-in word's stays with the app, so a corrected draft reaches it.
  expect(keptIpa(builtIn, "colander")).toEqual({});
  refresh([]);
});

it("carries your own words' pronunciation through CSV", () => {
  refresh([
    editable.parse({
      id: "6f1c2b1e-1f2a-4c3b-9d4e-5a6b7c8d9e0f",
      target: "gasket",
      topic: "Home",
      type: "Noun",
      definition: "A rubber seal",
      zhHint: null,
      aliases: [],
      tags: [],
      exampleTemplate: "Replace the ___.",
      removed: false,
      ipa: "/ˈɡæskɪt/",
    }),
  ]);
  const own = find("6f1c2b1e-1f2a-4c3b-9d4e-5a6b7c8d9e0f");
  const { rows } = readWords(toCsv([own, find("wp001")], new Map()));
  expect(rows.map((r) => r.word.ipa)).toEqual(["/ˈɡæskɪt/", undefined]);
  refresh([]);
});
