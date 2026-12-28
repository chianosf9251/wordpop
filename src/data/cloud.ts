import { createClient } from "@supabase/supabase-js";
import { backup, db, replace } from "./db";
import { cloudSnapshot, mergeSnapshots, stable } from "./sync-merge";
import { snapshot, type Backup } from "../domain/core";
import { cloudUrl, cloudKey } from "./cloud-config";

export const cloud = createClient(cloudUrl, cloudKey, {
  auth: {
    flowType: "pkce",
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
const same = (a: unknown, b: unknown) => stable(a) === stable(b);
async function syncAccount(owner: string) {
  const link = await db.syncMeta.get("account");
  // A link to an earlier Supabase project says nothing about this one.
  const meta = link?.project === cloudUrl ? link : undefined;
  if (meta && meta.owner !== owner)
    throw new Error(
      "This browser is linked to another Wordpop account. Use a separate browser profile for this account.",
    );
  for (let retry = 0; retry < 4; retry++) {
    const local = cloudSnapshot(await backup());
    const response = await cloud
      .from("wordpop_state")
      .select("revision,snapshot")
      .eq("owner_id", owner)
      .maybeSingle();
    if (response.error) throw response.error;
    const remote = response.data
      ? cloudSnapshot(snapshot.parse(response.data.snapshot))
      : undefined;
    const merged = remote
      ? mergeSnapshots(local, remote, meta?.baseline)
      : local;
    if (!remote || !same(merged, remote)) {
      const commit = response.data
        ? await cloud
            .from("wordpop_state")
            .update({ snapshot: merged })
            .eq("owner_id", owner)
            .eq("revision", response.data.revision)
            .select("revision")
            .maybeSingle()
        : await cloud
            .from("wordpop_state")
            .insert({ owner_id: owner, snapshot: merged })
            .select("revision")
            .maybeSingle();
      if (commit.error?.code === "23505" || (!commit.error && !commit.data))
        continue;
      if (commit.error) throw commit.error;
    }
    const {
      data: { session },
    } = await cloud.auth.getSession();
    if (session?.user.id !== owner)
      throw new Error("Account changed during sync");
    // Keep local active rounds device-specific and preserve changes made while
    // the network request was in flight.
    await db.transaction("rw", db.tables, async () => {
      const latest = cloudSnapshot(await backup()),
        active = await db.sessions.where("status").equals("active").first();
      const combined = same(latest, local)
        ? merged
        : mergeSnapshots(latest, merged, local);
      const restored: Backup = {
        ...combined,
        sessions: combined.sessions.map((s) => {
          if (
            active?.id === s.id &&
            active.position === s.position &&
            active.phase === s.phase &&
            !(
              active.diagnostic &&
              active.position === 0 &&
              active.phase === "question" &&
              combined.attempts.some((a) => a.sessionId !== active.id)
            )
          ) {
            return { ...s, status: "active", feedback: active.feedback };
          }
          return s;
        }),
      };
      if (
        !same(cloudSnapshot(restored), latest) ||
        (active &&
          !restored.sessions.some(
            (s) => s.id === active.id && s.status === "active",
          ))
      ) {
        // Keep feedback text when a local round is being answered.
        await replace(restored);
      }
      await db.syncMeta.put({
        id: "account",
        owner,
        baseline: merged,
        project: cloudUrl,
      });
    });
    return;
  }
  throw new Error("Another device is updating Wordpop. Try again shortly.");
}
let running: Promise<void> | undefined;
function exclusive(operation: () => Promise<void>) {
  running = (
    navigator.locks
      ? navigator.locks
          .request("wordpop-cloud-sync", operation)
          .then(() => undefined)
      : operation()
  ).finally(() => {
    running = undefined;
  });
  return running;
}
export function synchronize(owner: string) {
  return running || exclusive(() => syncAccount(owner));
}
export async function resetBrowser() {
  // A sync still in flight would write the baseline back after the reset.
  while (running) await running.catch(() => {});
  return exclusive(async () => {
    // Local scope keeps other devices signed in. It can report a network error
    // after removing this browser's session, so check the session instead.
    await cloud.auth.signOut({ scope: "local" });
    const { data } = await cloud.auth.getSession();
    if (data.session) throw new Error("Could not sign out");
    await replace();
  });
}
