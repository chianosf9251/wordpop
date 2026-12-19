import Dexie, { type Table } from "dexie";
import {
  type Attempt,
  type Change,
  type Card,
  type Entry,
  type Session,
  type Prefs,
  type Backup,
  type Mode,
  refresh,
  defaults,
  grade,
  eligible,
  schedule,
  day,
  find,
  snapshot,
} from "./core";
export type SyncMetadata = { id: string; owner: string; baseline?: Backup };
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
          c = await db.cards.get(wordId),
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
          result: grade(find(wordId), a.answer, s.hints, a.skip),
          hintKinds: s.hints,
          elapsedActiveMs: a.elapsed,
          mode: s.mode,
          schedulerEligible: eligible(s.mode, at, c),
          catalogVersion: 1,
          gradingVersion: 1,
        };
        if (event.schedulerEligible) {
          const prior = await db.attempts
            .where("wordId")
            .equals(wordId)
            .filter((x) => x.schedulerEligible && x.studyDay === studyDay)
            .count();
          await db.cards.put(schedule(c, event, !prior));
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
    for (const t of db.tables.filter((t) => t.name !== "syncMeta")) {
      await t.clear();
      if (b) await t.bulkAdd(b[t.name as "cards"]);
    }
    if (!b) await db.settings.put(defaults);
  });
}

export async function importWords(entries: Change[]) {
  const { editable, norm, words } = await import("./core");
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
    const added = validated.filter((entry) => {
      const signature = key(entry);
      if (existing.has(signature)) return false;
      existing.add(signature);
      return true;
    });
    await db.settings.update("prefs", {
      changes: [...(prefs.changes || []), ...added],
    });
    return { added: added.length, duplicates: validated.length - added.length };
  });
}
