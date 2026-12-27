import { type Change, find } from "../domain/core";
import { db } from "./db";

export async function changeWord(c: Change) {
  await db.transaction("rw", db.sessions, db.settings, async () => {
    const prefs = (await db.settings.get("prefs"))!;
    await db.settings.update("prefs", {
      changes: [
        ...(prefs.changes || []).filter((x) => x.id !== c.id),
        {
          ...c,
          // Keep the original date; only brand new words get today's.
          addedAt:
            prefs.changes?.find((x) => x.id === c.id)?.addedAt ??
            (find(c.id) ? undefined : Date.now()),
        },
      ],
    });
    const s = await db.sessions.where("status").equals("active").first();
    if (s?.ids.includes(c.id) && (c.removed || find(c.id)?.target !== c.target))
      await db.sessions.update(s.id, { status: "closed", feedback: undefined });
  });
}
