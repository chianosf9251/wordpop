import { readWords } from "../domain/csv";
import Dexie, { type Table } from "dexie";
import {
  type Attempt,
  type Change,
  type Card,
  type Entry,
  type Plan,
  type Session,
  type Prefs,
  type Backup,
  type Mode,
  refresh,
  defaults,
  grade,
  eligible,
  day,
  find,
  snapshot,
  curated,
} from "../domain/core";
import { plainCase } from "../domain/bulk";
import {
  SCHEDULER,
  changesOf,
  plansOf,
  replay,
  schedule,
  skillOf,
} from "../domain/scheduling";
import { skillFor } from "../domain/exercises";
export type SyncMetadata = {
  id: string;
  owner: string;
  baseline?: Backup;
  // The Supabase project the link was made with.
  project?: string;
};
class Store extends Dexie {
  attempts!: Table<Attempt, string>;
  cards!: Table<Card, string>;
  sessions!: Table<Session, string>;
  settings!: Table<Prefs, string>;
  notebook!: Table<Entry, string>;
  syncMeta!: Table<SyncMetadata, string>;
  constructor() {
    super("wordpop-project-v1");
    this.version(1).stores({
      attempts:
        "id, wordId, sessionId, studyDay, at, [wordId+at], &[sessionId+position+tryNo]",
      cards: "wordId,dueAt,stage,lastAt",
      notebook: "wordId,updatedAt",
      sessions: "id,startedAt,status",
      settings: "key",
    });
    this.version(2).stores({ syncMeta: "id" });
  }
}
export let db = new Store();
export let temporary = false;
export async function fallback() {
  const memory = await import("fake-indexeddb");
  Dexie.dependencies.indexedDB = memory.indexedDB;
  Dexie.dependencies.IDBKeyRange = memory.IDBKeyRange;
  db = new Store();
  temporary = true;
}
export async function init() {
  if (!(await db.settings.get("prefs"))) await db.settings.put(defaults);
  await reschedule();
  await lowerImports();
}
/**
 * Once: words imported before lists were lowercased get the same treatment.
 * Only the learner's own words, and only the first letter.
 */
export async function lowerImports() {
  const done = "wordpop-lowercased-2";
  if (globalThis.localStorage?.getItem(done)) return;
  await db.transaction("rw", db.settings, async () => {
    const prefs = (await db.settings.get("prefs"))!;
    const changes = (prefs.changes || []).map((c) =>
      curated.has(c.id) ? c : { ...c, target: plainCase(c.target) },
    );
    await db.settings.update("prefs", { changes });
  });
  globalThis.localStorage?.setItem(done, "1");
}
/** Replace cards saved by an older scheduler with a replay of the attempts. */
export function reschedule() {
  return db.transaction("rw", db.attempts, db.cards, db.notebook, async () => {
    const stale = await db.cards
      .filter((c) => c.scheduler !== SCHEDULER)
      .count();
    if (!stale) return;
    const cards = replay(
      await db.attempts.toArray(),
      "recall",
      plansOf(await db.notebook.toArray()),
    );
    await db.cards.bulkPut([...cards.values()]);
  });
}
export async function load() {
  const [attempts, cards, notes, prefs, s] = await Promise.all([
    db.attempts.orderBy("at").toArray(),
    db.cards.toArray(),
    db.notebook.toArray(),
    db.settings.get("prefs"),
    db.sessions.where("status").equals("active").first(),
  ]);
  refresh(prefs?.changes || []);
  return {
    attempts,
    cards: new Map(cards.map((c) => [c.wordId, c])),
    // Recognition cards are not stored; the attempt log is their record.
    recognition: replay(attempts, "recognition", plansOf(notes)),
    notes: new Map(notes.map((n) => [n.wordId, n])),
    prefs: prefs || defaults,
    s,
  };
}
export function begin(ids: string[], mode: Mode, diagnostic = false) {
  return db.transaction("rw", db.sessions, async () => {
    await db.sessions
      .where("status")
      .equals("active")
      .modify({ status: "closed", feedback: undefined });
    if (ids.length)
      await db.sessions.add({
        id: crypto.randomUUID(),
        ids: [...new Set(ids)],
        position: 0,
        mode,
        diagnostic,
        startedAt: Date.now(),
        updatedAt: Date.now(),
        phase: "question",
        status: "active",
        hints: [],
      });
  });
}
type Action =
  | { kind: "hint"; hint: Session["hints"][number] }
  | { kind: "check"; answer: string; skip: boolean; elapsed: number | null }
  | { kind: "next" };
function reduce(s: Session, a: Action, updatedAt: number): Session {
  if (s.phase !== (a.kind === "next" ? "feedback" : "question"))
    throw Error("Phase changed");
  if (a.kind === "hint")
    return { ...s, updatedAt, hints: [...new Set([...s.hints, a.hint])] };
  if (a.kind === "check")
    return {
      ...s,
      updatedAt,
      phase: "feedback",
      feedback: a.skip ? "" : a.answer,
    };
  const last = s.position === s.ids.length - 1;
  return {
    ...s,
    updatedAt,
    hints: [],
    feedback: undefined,
    phase: last ? "summary" : "question",
    position: last ? s.position : s.position + 1,
  };
}
export function act(old: Session, a: Action, at = Date.now()) {
  return db.transaction(
    "rw",
    db.attempts,
    db.sessions,
    db.settings,
    db.cards,
    db.notebook,
    async () => {
      const s = await db.sessions.get(old.id);
      if (
        !s ||
        s.status !== "active" ||
        s.position !== old.position ||
        s.phase !== old.phase
      )
        throw Error("Round changed");
      refresh((await db.settings.get("prefs"))?.changes || []);
      const next = reduce(s, a, at);
      if (a.kind === "check") {
        const wordId = s.ids[s.position],
          recall = await db.cards.get(wordId),
          history = await db.attempts.where("wordId").equals(wordId).toArray(),
          note = await db.notebook.get(wordId),
          plans = plansOf(note ? [note] : []),
          recognition = replay(history, "recognition", plans).get(wordId),
          skill = skillFor(s, recall, recognition),
          c = skill === "recall" ? recall : recognition,
          timezone = (await db.settings.get("prefs"))!.timezone,
          studyDay = day(at, timezone);
        const event: Attempt = {
          id: crypto.randomUUID(),
          wordId,
          sessionId: s.id,
          position: s.position,
          tryNo: 1,
          at,
          studyDay,
          timezone,
          // A meaning choice answers with the ID of the chosen definition.
          result:
            skill === "recognition"
              ? a.skip
                ? "Skip"
                : a.answer === wordId
                  ? "Target"
                  : "Miss"
              : grade(find(wordId), a.answer, s.hints, a.skip),
          hintKinds: s.hints,
          elapsedActiveMs: a.elapsed,
          mode: s.mode,
          schedulerEligible: eligible(s.mode, at, c),
          catalogVersion: 1,
          gradingVersion: 1,
          skill,
        };
        if (event.schedulerEligible && skill === "recall") {
          const first = !history.some(
            (x) =>
              x.schedulerEligible &&
              x.studyDay === studyDay &&
              skillOf(x) === "recall",
          );
          await db.cards.put(schedule(c, event, first));
        }
        await db.attempts.add(event);
      }
      if (next.phase === "summary" && s.diagnostic)
        await db.settings.update("prefs", { diagnosed: true });
      await db.sessions.put(next);
    },
  );
}
export const edit = (wordId: string, fields: Partial<Entry>) =>
  db.transaction("rw", db.notebook, async () =>
    db.notebook.put({
      wordId,
      saved: false,
      note: "",
      ambiguous: false,
      ...(await db.notebook.get(wordId)),
      ...fields,
      updatedAt: Date.now(),
    }),
  );
/** The learner sets a word's status and next review by hand. */
export const setPlan = (
  wordId: string,
  status: Plan["status"],
  dueAt: number,
  at = Date.now(),
) =>
  db.transaction("rw", db.attempts, db.cards, db.notebook, async () => {
    const plan = changesOf((await db.notebook.get(wordId))?.plan, {
      status,
      dueAt,
      at,
    });
    await edit(wordId, { plan });
    const history = await db.attempts.where("wordId").equals(wordId).toArray();
    const card = replay(history, "recall", new Map([[wordId, plan]])).get(
      wordId,
    );
    if (card) await db.cards.put(card);
    else await db.cards.delete(wordId);
  });
export const backup = () =>
  db.transaction("r", db.tables, async (): Promise<Backup> => ({
    schemaVersion: 1,
    catalogVersion: 1,
    exportedAt: Date.now(),
    settings: await db.settings.toArray(),
    attempts: await db.attempts.orderBy("at").toArray(),
    sessions: (await db.sessions.toArray()).map((s) => ({
      ...s,
      feedback: undefined,
    })),
    notebook: await db.notebook.toArray(),
    cards: await db.cards.toArray(),
  }));
export function replace(raw?: unknown) {
  const b = raw === undefined ? null : snapshot.parse(raw);
  return db.transaction("rw", db.tables, async () => {
    // A reset also forgets the sync baseline, so the emptied tables are never
    // merged into the account as deletions. A restore keeps it.
    for (const t of db.tables.filter((t) => !b || t.name !== "syncMeta")) {
      await t.clear();
      if (b) await t.bulkAdd(b[t.name as "cards"]);
    }
    if (!b) await db.settings.put(defaults);
  });
}

export async function importWords(entries: Change[]) {
  const { editable, norm, words } = await import("../domain/core");
  const validated = entries.map((entry) => editable.parse(entry));
  return db.transaction("rw", db.settings, async () => {
    const prefs = (await db.settings.get("prefs"))!;
    refresh(prefs.changes || []);
    const key = (entry: Pick<Change, "topic" | "target" | "definition">) =>
      JSON.stringify([
        norm(entry.topic),
        norm(entry.target),
        norm(entry.definition),
      ]);
    const existing = new Set(words.map(key));
    const added = validated
      .filter((entry) => {
        const signature = key(entry);
        if (existing.has(signature)) return false;
        existing.add(signature);
        return true;
      })
      .map((entry) => ({ addedAt: Date.now(), ...entry }));
    await db.settings.update("prefs", {
      changes: [...(prefs.changes || []), ...added],
    });
    return { added: added.length, duplicates: validated.length - added.length };
  });
}

/**
 * Merge a CSV export back in. Words you have edited or removed, and notes you
 * have written, are never overwritten.
 */
export async function importCsv(text: string) {
  const { rows, invalid } = readWords(text);
  return db.transaction("rw", db.settings, db.notebook, async () => {
    const prefs = (await db.settings.get("prefs"))!;
    const changes = new Map((prefs.changes || []).map((c) => [c.id, c]));
    refresh([...changes.values()]);
    let added = 0,
      updated = 0;
    const fields = [
      "target",
      "topic",
      "type",
      "definition",
      "exampleTemplate",
      "zhHint",
      "tags",
      "aliases",
    ] as const;
    for (const { word, saved, note, example } of rows) {
      const current = find(word.id);
      if (!current) {
        changes.set(word.id, { addedAt: Date.now(), ...word });
        added++;
      } else if (
        !changes.has(word.id) &&
        fields.some(
          (f) => JSON.stringify(current[f]) !== JSON.stringify(word[f]),
        )
      ) {
        changes.set(word.id, word);
        updated++;
      }
      const entry = await db.notebook.get(word.id);
      const fill = {
        ...(saved && !entry?.saved && { saved }),
        ...(note && !entry?.note && { note }),
        ...(example && !entry?.example && { example }),
      };
      if (Object.keys(fill).length) await edit(word.id, fill);
    }
    await db.settings.update("prefs", { changes: [...changes.values()] });
    refresh([...changes.values()]);
    return { added, updated, invalid };
  });
}
