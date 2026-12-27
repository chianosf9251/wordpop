import { type Backup, snapshot } from "../domain/core";
import { changesOf, plansOf, replay } from "../domain/scheduling";

// Postgres jsonb may return object fields in a different order.
export function stable(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(stable).join(",") + "]";
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return (
      "{" +
      Object.keys(record)
        .filter((k) => record[k] !== undefined)
        .sort()
        .map((k) => JSON.stringify(k) + ":" + stable(record[k]))
        .join(",") +
      "}"
    );
  }
  return JSON.stringify(value) ?? "null";
}
const equal = (a: unknown, b: unknown) => stable(a) === stable(b);
export function cloudSnapshot(data: Backup): Backup {
  return {
    ...data,
    exportedAt: 0,
    settings: data.settings.map((p) => ({
      ...p,
      changes: [...p.changes].sort((a, b) => a.id.localeCompare(b.id)),
    })),
    sessions: data.sessions
      .map((s) => ({ ...s, status: "closed" as const, feedback: undefined }))
      .sort((a, b) => a.id.localeCompare(b.id)),
    attempts: [...data.attempts].sort(
      (a, b) => a.at - b.at || a.id.localeCompare(b.id),
    ),
    notebook: [...data.notebook].sort((a, b) =>
      a.wordId.localeCompare(b.wordId),
    ),
    cards: [...data.cards].sort((a, b) => a.wordId.localeCompare(b.wordId)),
  };
}
function mergeRecords<T>(
  local: T[],
  remote: T[],
  baseline: T[],
  key: (v: T) => string,
  resolve: (l: T, r: T, base?: T) => T = (l) => l,
): T[] {
  const l = new Map(local.map((v) => [key(v), v])),
    r = new Map(remote.map((v) => [key(v), v])),
    b = new Map(baseline.map((v) => [key(v), v]));
  const result: T[] = [];
  for (const id of [
    ...new Set([...l.keys(), ...r.keys(), ...b.keys()]),
  ].sort()) {
    const lv = l.get(id),
      rv = r.get(id),
      bv = b.get(id);
    const value = equal(lv, bv)
      ? rv
      : equal(rv, bv)
        ? lv
        : lv === undefined
          ? rv
          : rv === undefined
            ? lv
            : resolve(lv, rv, bv);
    if (value !== undefined) result.push(value);
  }
  return result;
}
/**
 * A device on an older release drops fields it does not know when it syncs.
 * Take them back from whichever copy still has them. None of these fields is
 * ever removed on purpose, only changed.
 */
function keep<T extends object>(
  merged: T[],
  key: (v: T) => string,
  fields: (keyof T)[],
  ...sources: T[][]
) {
  const maps = sources.map((s) => new Map(s.map((v) => [key(v), v])));
  return merged.map((value) => {
    const result = { ...value };
    for (const field of fields)
      for (const map of maps) {
        if (result[field] !== undefined) break;
        const found = map.get(key(value))?.[field];
        if (found !== undefined) result[field] = found;
      }
    return result;
  });
}
export function mergeSnapshots(
  local: Backup,
  remote: Backup,
  base?: Backup,
): Backup {
  const lp = local.settings[0],
    rp = remote.settings[0],
    bp = base?.settings[0];
  const prefs = { ...rp };
  for (const key of Object.keys(lp) as (keyof typeof lp)[]) {
    if (key === "changes" || key === "diagnosed") continue;
    if (bp && !equal(lp[key], bp[key]))
      Object.assign(prefs, { [key]: lp[key] });
  }
  prefs.diagnosed = lp.diagnosed || rp.diagnosed;
  // An older release drops this too; see keep() above.
  prefs.background ??= lp.background ?? bp?.background;
  prefs.changes = mergeRecords(
    lp.changes,
    rp.changes,
    bp?.changes || [],
    (v) => v.id,
  );
  const attempts = mergeRecords(
    local.attempts,
    remote.attempts,
    base?.attempts || [],
    (v) => v.sessionId + ":" + v.position + ":" + v.tryNo,
    (l, r) => (l.at >= r.at ? l : r),
  );
  const sessions = mergeRecords(
    local.sessions,
    remote.sessions,
    base?.sessions || [],
    (v) => v.id,
    (l, r) => (l.updatedAt >= r.updatedAt ? l : r),
  );
  const notebook = mergeRecords(
    local.notebook,
    remote.notebook,
    base?.notebook || [],
    (v) => v.wordId,
    (l, r, b) => {
      const latest = l.updatedAt >= r.updatedAt ? l : r;
      if (!b) return latest;
      const result = { ...latest };
      for (const key of [
        "saved",
        "note",
        "challenge",
        "ambiguous",
        "example",
      ] as const) {
        if (equal(l[key], b[key])) Object.assign(result, { [key]: r[key] });
        else if (equal(r[key], b[key]))
          Object.assign(result, { [key]: l[key] });
      }
      return result;
    },
  );
  // A concurrent reset can remove a session or custom word while another device
  // grades it. Retain references required by the surviving attempt history.
  const sessionIds = new Set(sessions.map((s) => s.id));
  for (const a of attempts) {
    if (!sessionIds.has(a.sessionId)) {
      const s =
        local.sessions.find((s) => s.id === a.sessionId) ||
        remote.sessions.find((s) => s.id === a.sessionId);
      if (s) {
        sessions.push(s);
        sessionIds.add(s.id);
      }
    }
  }
  const needed = new Set([
    ...sessions.flatMap((s) => s.ids),
    ...notebook.map((n) => n.wordId),
  ]);
  const wordIds = new Set(prefs.changes.map((c) => c.id));
  for (const c of [...lp.changes, ...rp.changes]) {
    if (needed.has(c.id) && !wordIds.has(c.id)) {
      prefs.changes.push({ ...c, removed: true });
      wordIds.add(c.id);
    }
  }
  const restored = keep(
    attempts,
    (v) => v.id,
    ["skill", "easy"],
    local.attempts,
    base?.attempts || [],
    remote.attempts,
  );
  prefs.changes = keep(
    prefs.changes,
    (v) => v.id,
    ["addedAt"],
    lp.changes,
    bp?.changes || [],
    rp.changes,
  );
  // Changes by hand are a history, like attempts: both devices' are kept, so
  // the latest one decides.
  const planned = [local, remote, ...(base ? [base] : [])].flatMap(
    (b) => b.notebook,
  );
  const notes = keep(
    notebook,
    (v) => v.wordId,
    ["example"],
    local.notebook,
    base?.notebook || [],
    remote.notebook,
  ).map((n) => {
    const plan = changesOf(
      ...planned.filter((x) => x.wordId === n.wordId).map((x) => x.plan),
    );
    return plan.length ? { ...n, plan } : n;
  });
  return snapshot.parse(
    cloudSnapshot({
      ...local,
      settings: [prefs],
      sessions,
      attempts: restored,
      notebook: notes,
      cards: [...replay(restored, "recall", plansOf(notes)).values()],
    }),
  );
}
