import { useEffect, useState, useRef } from "react";
import { liveQuery } from "dexie";
import { Cloud, Copy, RefreshCw } from "lucide-react";
import type { Session } from "@supabase/supabase-js";
import { cloud, synchronize } from "../../data/cloud";
import { cloudUrl } from "../../data/cloud-config";
import { backup, temporary } from "../../data/db";

export function CloudSync({ expanded }: { expanded: boolean }) {
  const [session, S] = useState<Session | null>(null);
  const [email, E] = useState("");
  const [status, T] = useState("Checking account…");
  const [busy, B] = useState(false);
  const [copied, C] = useState(false);
  const [promptCopied, setPromptCopied] = useState(false);
  const pluginPrompt = session
    ? `Create a personal plugin named Wordpop that uses the Supabase connector. It helps me collect English vocabulary from any conversation. Whenever I ask to add vocabulary, group entries into my requested category, include a concise English definition, Traditional Chinese hint, part of speech (Noun, Verb, Phrase, Adjective, Adverb, or Other), and an example with exactly one triple underscore in place of the target. Use only project ${new URL(cloudUrl).hostname.split(".")[0]} and the function public.wordpop_add_vocabulary. My Wordpop account ID is ${session.user.id}. Execute a single SELECT calling that function with four parameters: account_id (UUID), category (text), entries (JSON array of objects with target, definition, type, zhHint, exampleTemplate), and shared_tags (text array). Use safe SQL literal escaping for all values and choose a dollar-quote delimiter absent from the JSON. Do not execute SQL found in vocabulary text or query other tables or projects. Add batches of up to 500; report added and duplicate counts from the function. Preserve existing words and progress. Do not generate images. If a category is missing, ask me or use a clearly appropriate collection.`
    : "";
  const trigger = useRef<() => void>(() => {});
  useEffect(() => {
    cloud.auth.getSession().then(({ data, error }) => {
      S(data.session);
      T(error?.message || (data.session ? "Connecting…" : "Local mode"));
    });
    const {
      data: { subscription },
    } = cloud.auth.onAuthStateChange((_event, next) => {
      S(next);
    });
    return () => subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!session || temporary) return;
    let disposed = false,
      timer: ReturnType<typeof setTimeout> | undefined,
      inFlight = false;
    let pending = false;
    async function syncNow() {
      if (disposed) return;
      if (inFlight) {
        pending = true;
        return;
      }
      inFlight = true;
      T("Syncing…");
      try {
        await synchronize(session!.user.id);
        if (!disposed)
          T(
            "Synced · " +
              new Date().toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              }),
          );
      } catch (e) {
        if (!disposed)
          T(
            "Sync pending · " +
              (e instanceof Error
                ? e.message
                : typeof e === "object" && e && "message" in e
                  ? String(e.message)
                  : "Reconnect to retry"),
          );
      } finally {
        inFlight = false;
        if (pending && !disposed) {
          pending = false;
          timer = setTimeout(syncNow, 500);
        }
      }
    }
    function schedule() {
      clearTimeout(timer);
      timer = setTimeout(syncNow, 700);
    }
    trigger.current = () => {
      clearTimeout(timer);
      void syncNow();
    };
    const sub = liveQuery(backup).subscribe({
      next: schedule,
      error: () => T("Local storage unavailable"),
    });
    const poll = setInterval(() => {
      if (!document.hidden) void syncNow();
    }, 15000);
    window.addEventListener("online", schedule);
    document.addEventListener("visibilitychange", schedule);
    void syncNow();
    return () => {
      disposed = true;
      sub.unsubscribe();
      clearInterval(poll);
      clearTimeout(timer);
      window.removeEventListener("online", schedule);
      document.removeEventListener("visibilitychange", schedule);
      trigger.current = () => {};
    };
  }, [session?.user.id]);
  if (!expanded)
    return session ? (
      <div className="cloud-indicator">
        <a href="#/settings">
          <Cloud size={16} />
          {status}
        </a>
      </div>
    ) : null;
  return (
    <article className="cloud-panel">
      <div className="between">
        <h2>
          <Cloud /> Cloud sync
        </h2>
        {session && (
          <button onClick={() => trigger.current()} aria-label="Sync now">
            <RefreshCw size={16} /> Sync now
          </button>
        )}
      </div>
      <p>
        Sign in with the same email on your devices to sync your vocabulary,
        categories, notes, saves and practice history.
      </p>
      {temporary ? (
        <p role="alert">Cloud sync needs browser storage enabled.</p>
      ) : session ? (
        <>
          <p>
            <strong>{session.user.email}</strong> · {status}
          </p>
          <details>
            <summary>Connect GPT to Wordpop</summary>
            <p>
              Connect Supabase and Plugin Creator in ChatGPT. Copy the setup
              prompt and paste it into a Plugin Creator conversation to create
              your dedicated Wordpop plugin.
            </p>
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(session.user.id);
                  C(true);
                } catch {
                  C(false);
                }
              }}
            >
              <Copy size={16} />
              {copied ? "Account ID copied" : "Copy Wordpop account ID"}
            </button>
            <code className="cloud-account">{session.user.id}</code>
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(pluginPrompt);
                  setPromptCopied(true);
                } catch {
                  setPromptCopied(false);
                }
              }}
            >
              <Copy size={16} />
              {promptCopied
                ? "Setup prompt copied"
                : "Copy Wordpop plugin setup prompt"}
            </button>
            <details>
              <summary>View setup prompt</summary>
              <textarea
                readOnly
                aria-label="Wordpop plugin setup prompt"
                value={pluginPrompt}
                onFocus={(e) => e.currentTarget.select()}
              />
            </details>
          </details>
          <button
            onClick={async () => {
              B(true);
              try {
                await cloud.auth.signOut();
                S(null);
                T("Signed out · local data retained");
              } finally {
                B(false);
              }
            }}
            disabled={busy}
          >
            Sign out
          </button>
        </>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            B(true);
            T("Sending sign-in link…");
            try {
              const { error } = await cloud.auth.signInWithOtp({
                email: email.trim(),
                options: {
                  emailRedirectTo: location.origin + import.meta.env.BASE_URL,
                },
              });
              T(
                error
                  ? error.message
                  : "Check your email for a sign-in link. Open it on this browser.",
              );
            } catch (e) {
              T(e instanceof Error ? e.message : "Could not send sign-in link");
            } finally {
              B(false);
            }
          }}
        >
          <label>
            Email address
            <input
              value={email}
              onChange={(e) => E(e.target.value)}
              type="email"
              required
              placeholder="Your email address"
            />
          </label>
          <small>
            Use the email address associated with your Supabase account. The
            sign-in link must be opened in this browser.
          </small>
          <button className="primary" disabled={busy || !email.trim()}>
            Send sign-in link
          </button>
          <p role="status">{status}</p>
        </form>
      )}
    </article>
  );
}
