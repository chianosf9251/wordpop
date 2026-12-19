import { createRoot } from "react-dom/client";
import {
  useState as stateHook,
  useEffect,
  useRef,
  createContext,
  useContext,
} from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Layers,
  BookOpen,
  ChartNoAxesColumn,
  Settings,
  Heart,
  Lightbulb,
  Languages,
  SkipForward,
  ArrowRight,
  SlidersHorizontal,
  Volume2,
  Check,
  RotateCcw,
  Search,
  Plus,
  X,
  ChevronRight,
  Pause,
  Play,
  Clock,
  Target,
  Bookmark,
  PenLine,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { DateTime } from "luxon";
import {
  type Change,
  type Word,
  type Mode,
  type Session,
  type Prefs,
  type Backup,
  words,
  find,
  day,
  topics,
  diagnostic,
  select,
  eligible,
  metrics,
  accuracy,
  rank,
  almost,
  state,
  results,
  snapshot,
} from "./core";
import {
  db,
  temporary,
  fallback,
  load,
  init,
  act,
  begin,
  edit,
  backup,
  replace,
  importWords,
} from "./db";
import { parseVocabulary, type ImportRow } from "./bulk";
import css from "./ui.module.css";
import { CloudSync } from "./CloudSync";
const useState = stateHook;
const base = import.meta.env.BASE_URL;
type Data = Awaited<ReturnType<typeof load>>;
const Context = createContext<Data>(null!);
const useData = () => useContext(Context);
const synth = window.speechSynthesis;
const go = (path: string) => {
  location.hash = "/" + path;
};
const today = (p: Prefs) => day(Date.now(), p.timezone);
const date = (n: number, p: Prefs) =>
  DateTime.fromMillis(n, { zone: p.timezone }).toFormat("MMM d, h:mm a");
function HeartButton({ id }: { id: string }) {
  const saved = useData().notes.get(id)?.saved;
  return (
    <button
      className="icon"
      aria-label={saved ? "Unsave" : "Save"}
      aria-pressed={!!saved}
      onClick={() => edit(id, { saved: !saved })}
    >
      <Heart fill={saved ? "currentColor" : "none"} />
    </button>
  );
}
function Media({ w, hideText = false }: { w: Word; hideText?: boolean }) {
  const { prefs } = useData(),
    [paused, set] = useState(
      !prefs.motion || matchMedia("(prefers-reduced-motion: reduce)").matches,
    ),
    [hidden, hide] = useState(false),
    [failed, fail] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const ob = new IntersectionObserver(([e]) => hide(!e.isIntersecting));
    ob.observe(ref.current!);
    return () => ob.disconnect();
  }, []);
  const m = w.media,
    anim = m.kind === "Animation",
    still = anim && (paused || hidden);
  return (
    <div className={"media " + w.type} ref={ref}>
      <div className="tools">
        <span className="badge">
          <span />
          {w.type}
        </span>
        <HeartButton id={w.id} />
      </div>
      {failed || !m.path ? (
        <div className="context">
          <BookOpen aria-hidden="true" />
          {hideText ? "Recall the missing expression" : w.definition}
        </div>
      ) : (
        <>
          <img
            alt={m.description}
            onError={() => fail(true)}
            src={base + (still ? m.poster : m.path)}
          />
          {still && <img src={base + m.after} alt="After" />}
        </>
      )}
      {anim && (
        <button className="motion" onClick={() => set(!paused)}>
          {paused ? <Play /> : <Pause />}
          {paused ? "Play" : "Pause"}
        </button>
      )}
    </div>
  );
}
function Listen({ text, label }: { text: string; label: string }) {
  const { prefs } = useData();
  return (
    <button
      disabled={!synth}
      onClick={() => {
        synth.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = "en-US";
        const voices = synth.getVoices();
        u.voice =
          voices.find((v) => v.name === prefs.voice) ||
          voices.find((v) => v.localService && v.lang === "en-US") ||
          null;
        u.rate = prefs.rate;
        synth.speak(u);
      }}
    >
      <Volume2 />
      {label}
    </button>
  );
}
const example = (w: Word) => w.exampleTemplate.replace("___", () => w.target);
function Explain({ w }: { w: Word }) {
  return (
    <>
      <h2>{w.target}</h2>
      <p>{w.definition}</p>
      <blockquote>{example(w)}</blockquote>
      {w.collocation && (
        <p>
          <b>Often used together</b> · {w.collocation}
        </p>
      )}
      {w.contrast && <p>{w.contrast}</p>}
      <div className="row">
        <Listen text={w.target} label="Listen to word" />
        <Listen text={example(w)} label="Listen to example" />
      </div>
    </>
  );
}
function Notes({ w }: { w: Word }) {
  const n = useData().notes.get(w.id),
    [draft, set] = useState(n?.note || ""),
    dirty = useRef(false);
  function save() {
    if (dirty.current) {
      dirty.current = false;
      edit(w.id, { note: draft }).catch(() => {
        dirty.current = true;
        alert("Save failed. Keep a copy of your note and try again.");
      });
    }
  }
  const flush = useRef(save);
  flush.current = save;
  useEffect(() => {
    const t = setTimeout(save, 300);
    return () => clearTimeout(t);
  }, [draft]);
  useEffect(() => {
    const f = () => flush.current();
    addEventListener("pagehide", f);
    return () => {
      removeEventListener("pagehide", f);
      f();
    };
  }, []);
  return (
    <>
      <textarea
        aria-label="Personal note"
        maxLength={4000}
        placeholder="Add a private note…"
        value={draft}
        onBlur={save}
        onChange={(e) => {
          dirty.current = true;
          set(e.target.value);
        }}
      />
      <button
        aria-pressed={n?.ambiguous}
        onClick={() => edit(w.id, { ambiguous: !n?.ambiguous })}
      >
        {n?.ambiguous ? "Flagged locally" : "Report ambiguous clue"}
      </button>
    </>
  );
}
const timed = new Set<string>();
async function start(ids: string[], mode: Mode = "Custom", diag = false) {
  if (!ids.length) return;
  await begin(ids, mode, diag);
  const s = await db.sessions.where("status").equals("active").first();
  if (s) timed.add(s.id);
  go("practice");
  window.scrollTo(0, 0);
}
function Question({ s }: { s: Session }) {
  const { attempts, prefs, cards } = useData(),
    w = find(s.ids[s.position]),
    [answer, set] = useState(""),
    [busy, lock] = useState(false),
    [error, err] = useState<Parameters<typeof act>[1] | null>(null);
  const input = useRef<HTMLInputElement>(null),
    next = useRef<HTMLButtonElement>(null),
    timer = useRef(performance.now()),
    feedback = s.phase === "feedback",
    event = attempts.find(
      (a) => a.sessionId === s.id && a.position === s.position,
    );
  useEffect(() => {
    let hidden = document.hidden ? performance.now() : 0;
    function change() {
      if (document.hidden) hidden = performance.now();
      else if (hidden) {
        timer.current += performance.now() - hidden;
        hidden = 0;
      }
    }
    document.addEventListener("visibilitychange", change);
    const m = find(s.ids[s.position + 1])?.media;
    if (m?.path) new Image().src = base + m.path;
    return () => {
      document.removeEventListener("visibilitychange", change);
      synth?.cancel();
    };
  }, []);
  useEffect(() => {
    if (feedback) next.current?.focus({ preventScroll: true });
    else if (innerWidth >= 720 || s.position)
      input.current?.focus({ preventScroll: true });
  }, [feedback]);
  async function run(a: Parameters<typeof act>[1]) {
    if (busy) return;
    lock(true);
    err(null);
    try {
      await act(s, a);
      if (a.kind === "next") {
        timed.add(s.id);
        scrollTo(0, 0);
      }
    } catch {
      err(a);
    } finally {
      lock(false);
    }
  }
  function check(skip = false) {
    if (!skip && !answer.trim()) {
      input.current?.focus();
      return;
    }
    run({
      kind: "check",
      answer,
      skip,
      elapsed: timed.has(s.id)
        ? Math.round(performance.now() - timer.current)
        : null,
    });
  }
  const context = !w.media.path,
    hint = context || s.hints.includes("Definition"),
    action = w.promptKind === "action",
    label = w.promptKind === "label";
  return (
    <article
      className="quiz"
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.repeat || e.nativeEvent.isComposing))
          e.preventDefault();
      }}
    >
      <Media w={w} />
      {!feedback ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            check();
          }}
        >
          <div className="eyebrow">{w.topic}</div>
          <div className="between">
            <h1>
              {context
                ? "Fill in the blank"
                : label
                  ? "What is this?"
                  : action
                    ? "What are they doing?"
                    : "What would you say?"}
            </h1>
            <small>
              {eligible(s.mode, Date.now(), cards.get(w.id))
                ? null
                : "Practice only"}
            </small>
          </div>
          {(!label ||
            [
              "wp004",
              "wp011",
              "wp021",
              "wp023",
              "wp034",
              "wp041",
              "wp042",
              "wp052",
              "wp055",
              "wp062",
              "wp071",
              "wp072",
              "wp074",
              "wp075",
              "wp081",
              "wp084",
              "wp091",
              "wp093",
            ].includes(w.id)) && <p className="cloze">{w.exampleTemplate}</p>}
          {action && (
            <small>
              Use the base verb{w.type === "Phrase" ? " + particle" : ""}
            </small>
          )}
          {hint && !context && <p>{w.definition}</p>}
          {s.hints.includes("Letters") && (
            <p>
              {w.target
                .split(" ")
                .map((v) => v[0] + " ·".repeat(v.length - 1))
                .join("　")}
            </p>
          )}
          {s.hints.includes("中文") && <p lang="zh-Hant-TW">{w.zhHint}</p>}
          <div className="answer">
            <input
              ref={input}
              maxLength={300}
              aria-label="Your answer"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="Type your answer…"
              value={answer}
              onChange={(e) => set(e.target.value)}
            />
            <button className="primary" disabled={busy}>
              Check <ArrowRight />
            </button>
          </div>
          <div className="row actions">
            <button
              type="button"
              disabled={busy || s.hints.includes("Letters")}
              onClick={() =>
                run({ kind: "hint", hint: hint ? "Letters" : "Definition" })
              }
            >
              <Lightbulb />
              {hint ? "Letters" : "Hint"}
            </button>
            {prefs.mandarin && w.zhHint && (
              <button
                type="button"
                disabled={busy || s.hints.includes("中文")}
                onClick={() => run({ kind: "hint", hint: "中文" })}
              >
                <Languages />
                中文提示
              </button>
            )}
            <button type="button" disabled={busy} onClick={() => check(true)}>
              Skip <SkipForward />
            </button>
          </div>
        </form>
      ) : (
        event && (
          <div role="status">
            <div className="between">
              <b>
                {["Miss", "Skip"].includes(event.result) ? (
                  <TriangleAlert />
                ) : (
                  <Check />
                )}{" "}
                {event.result === "Miss" && almost(s.feedback || "", w.target)
                  ? "Almost"
                  : {
                      Target: "Correct!",
                      Miss: "Try again later",
                      Assisted: "Correct with help",
                      Alternative: "That works too!",
                      Skip: "Skipped",
                    }[event.result]}{" "}
                {s.feedback && " · " + s.feedback}
              </b>
              <button
                className="primary"
                ref={next}
                disabled={busy}
                onClick={() => run({ kind: "next" })}
              >
                Next <ArrowRight />
              </button>
            </div>
            <Explain w={w} />
            <details>
              <summary>Add note or report ambiguous clue</summary>
              <Notes w={w} />
            </details>
          </div>
        )
      )}
      {error && (
        <div role="alert">
          Save failed. Your answer is still here.
          <button onClick={() => run(error)}>Retry save</button>
        </div>
      )}
    </article>
  );
}
function Practice() {
  const { s, prefs, attempts, cards, notes } = useData(),
    [show, toggle] = useState(false),
    [mode, M] = useState<Mode>("Daily"),
    [topic, T] = useState(""),
    [type, Y] = useState("");
  const { first, count } = metrics(attempts, today(prefs)),
    round = attempts.filter((a) => a.sessionId === s?.id),
    now = Date.now();
  const due = words.filter((w) => cards.get(w.id)?.dueAt! <= now),
    pool = words.filter(
      (w) =>
        (!topic
          ? mode !== "Daily" || !w.id.startsWith("hc") || cards.has(w.id)
          : topic === w.topic) &&
        (!type || type === w.type) &&
        (mode !== "Saved" || notes.get(w.id)?.saved),
    );
  const studied = new Set(
    attempts
      .filter((a) => a.studyDay === today(prefs) && a.result !== "Skip")
      .map((a) => a.wordId),
  );
  const remaining =
    mode === "Daily" ? Math.max(0, prefs.goal - count) : prefs.goal;
  const ids = select(
    pool.filter((w) => mode !== "Daily" || !studied.has(w.id)),
    cards,
    first,
    now,
    remaining,
    mode,
  );
  const upcoming = pool
    .map((w) => cards.get(w.id)?.dueAt || Infinity)
    .sort((a, b) => a - b)[0];
  const subset = (rs: string[]) =>
    round.filter((a) => rs.includes(a.result)).map((a) => a.wordId);
  return (
    <section className="practice">
      <div className="between heading">
        <div>
          <div className="eyebrow">Study session</div>
          <h2>
            {s?.diagnostic ? "Daily practice" : (s?.mode || mode) + " practice"}
          </h2>
        </div>
        <div className="row">
          <b>
            <Target /> Today {count}/{prefs.goal}
          </b>
          <small>
            <Clock /> {due.length} due
          </small>
          <button
            className="filter"
            aria-expanded={show}
            onClick={() => toggle(!show)}
          >
            <SlidersHorizontal />
            Session
          </button>
        </div>
      </div>
      <div className="segments">
        {s && s.ids.length > 20 ? (
          <span
            style={{
              background:
                "linear-gradient(90deg,var(--primary) " +
                (100 * round.length) / s.ids.length +
                "%,var(--line) 0)",
            }}
          />
        ) : (
          s?.ids.map((id, i) => (
            <span
              key={id}
              className={
                i < round.length ? "done" : s.position === i ? "current" : ""
              }
            />
          ))
        )}
      </div>
      {(show || !s) && (
        <article className="row">
          <select
            aria-label="Mode"
            value={mode}
            onChange={(e) => M(e.target.value as Mode)}
          >
            {["Daily", "Review", "Saved", "Custom"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <select
            aria-label="Situation"
            value={topic}
            onChange={(e) => T(e.target.value)}
          >
            <option value="">All situations</option>
            {topics.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <select
            aria-label="Type"
            value={type}
            onChange={(e) => Y(e.target.value)}
          >
            <option value="">Mixed</option>
            {[...new Set(words.map((w) => w.type))].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <button
            className="primary"
            disabled={!ids.length}
            onClick={() => {
              start(ids, mode);
              toggle(false);
            }}
          >
            Start new round · {ids.length}
          </button>
          {!ids.length && (
            <p>
              {count >= prefs.goal && mode === "Daily"
                ? "Daily goal reached."
                : "No matches ready."}{" "}
              {Number.isFinite(upcoming) &&
                "Next review · " + date(upcoming, prefs)}{" "}
              Try Custom for extra practice.
            </p>
          )}
        </article>
      )}
      {s && s.phase !== "summary" ? (
        <>
          <Question s={s} key={s.id + s.position} />
          <div className="between foot">
            <small>
              Card {s.position + 1} of {s.ids.length}
            </small>
            <small>
              {accuracy(round)}{" "}
              {s.mode === "Retry" ? "correct this retry" : "first try"}
            </small>
          </div>
        </>
      ) : s ? (
        <article>
          <h1>Round complete</h1>
          {results.map((r) => (
            <p key={r}>
              {r} · {subset([r]).length}
            </p>
          ))}
          <div className="row">
            <button
              disabled={!subset(["Miss", "Skip", "Assisted"]).length}
              onClick={() =>
                start(subset(["Miss", "Skip", "Assisted"]), "Retry")
              }
            >
              Retry missed
            </button>
            <button
              disabled={!subset(["Alternative"]).length}
              onClick={() => start(subset(["Alternative"]), "Retry")}
            >
              Review alternatives
            </button>
            <button onClick={() => openList(s.ids)}>
              Open these in Notebook
            </button>
            <button className="primary" onClick={() => begin([], "Daily")}>
              Finish
            </button>
          </div>
        </article>
      ) : (
        <h2>Choose your next round</h2>
      )}
      {due.length > 0 && (
        <button
          onClick={() =>
            start(
              select(words, cards, first, now, prefs.goal, "Review"),
              "Review",
            )
          }
        >
          Continue reviews · {due.length}
        </button>
      )}
    </section>
  );
}
function openList(ids: string[]) {
  sessionStorage.removeItem("scroll");
  sessionStorage.removeItem("filters");
  sessionStorage.setItem("subset", JSON.stringify(ids));
  go("notebook");
}
function App() {
  const data = useLiveQuery(load),
    [hash, H] = useState(location.hash),
    [, tick] = useState(0);
  useEffect(() => {
    const f = () => {
      synth?.cancel();
      H(location.hash);
      scrollTo(0, 0);
    };
    addEventListener("hashchange", f);
    const t = setInterval(() => tick(Date.now()), 30000);
    return () => {
      removeEventListener("hashchange", f);
      clearInterval(t);
    };
  }, []);
  const [, route = "practice", id] = hash.split("/");
  if (!data) return null;
  return (
    <Context.Provider value={data}>
      <div className={css.app} data-theme={data.prefs.theme}>
        <header>
          <div>
            <a className="brand" href="#/practice">
              <span>
                <Layers />
              </span>
              Wordpop
            </a>
            <nav>
              {[Layers, BookOpen, ChartNoAxesColumn].map((Icon, i) => {
                const name = ["Practice", "Notebook", "Progress"][i];
                return (
                  <a
                    key={name}
                    href={"#/" + name.toLowerCase()}
                    aria-current={
                      name.toLowerCase() === route ? "page" : undefined
                    }
                  >
                    <Icon />
                    {name}
                  </a>
                );
              })}
            </nav>
            <a className="settings" aria-label="Settings" href="#/settings">
              <Settings />
            </a>
          </div>
        </header>
        <main>
          {route === "settings" && (
            <h1 className="detail settings-heading">Settings</h1>
          )}
          <CloudSync expanded={route === "settings"} />
          {temporary && (
            <p role="alert">
              Temporary mode · Browser storage is unavailable. Export before
              closing or refreshing.
            </p>
          )}
          {new Set(
            data.attempts
              .filter(
                (a) => a.at > data.prefs.exportedAt && a.result !== "Skip",
              )
              .map((a) => a.studyDay),
          ).size >= 7 && (
            <button onClick={exportData}>
              Seven active days · Back up progress
            </button>
          )}
          {route === "notebook" ? (
            <Notebook id={id} />
          ) : route === "progress" ? (
            <Progress />
          ) : route === "settings" ? (
            <Preferences />
          ) : (
            <Practice />
          )}
        </main>
      </div>
    </Context.Provider>
  );
}
async function boot() {
  await init();
  if (!(await db.sessions.count())) {
    await begin(diagnostic, "Daily", true);
    timed.add((await db.sessions.toArray())[0].id);
  }
  createRoot(document.getElementById("root")!).render(<App />);
}
boot()
  .catch(async () => {
    await fallback();
    await boot();
  })
  .catch(
    () =>
      (document.body.textContent =
        "Storage unavailable. Enable IndexedDB to save progress."),
  );

import "./base.css";
const types = ["Noun", "Verb", "Phrase", "Adjective", "Adverb", "Other"];
async function changeWord(c: Change) {
  await db.transaction("rw", db.sessions, db.settings, async () => {
    const prefs = (await db.settings.get("prefs"))!;
    await db.settings.update("prefs", {
      changes: [...(prefs.changes || []).filter((x) => x.id !== c.id), c],
    });
    const s = await db.sessions.where("status").equals("active").first();
    if (s?.ids.includes(c.id) && (c.removed || find(c.id)?.target !== c.target))
      await db.sessions.update(s.id, { status: "closed", feedback: undefined });
  });
}
function Editor({ w, close }: { w?: Word; close: () => void }) {
  const [error, E] = useState("");
  return (
    <article className="editor">
      <div className="between">
        <h2>{w ? "Edit word" : "Add a word"}</h2>
        <button aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget),
            field = (k: string) => String(data.get(k) || "").trim(),
            list = (k: string) => [
              ...new Set(
                field(k)
                  .split(",")
                  .map((x) => x.trim())
                  .filter(Boolean),
              ),
            ];
          const c: Change = {
            id: w?.id || crypto.randomUUID(),
            target: field("Word or expression"),
            type: field("Type") as Change["type"],
            topic: field("Category"),
            tags: list("Tags"),
            definition: field("English definition"),
            exampleTemplate: field("Example"),
            zhHint: field("Chinese hint") || null,
            aliases: list("Alternatives"),
            removed: false,
          };
          if (
            !c.target ||
            !c.topic ||
            !c.definition ||
            c.exampleTemplate.split("___").length !== 2 ||
            [...c.tags, ...c.aliases].some((x) => x.length > 120)
          ) {
            E(
              "Fill in the required fields. Use exactly one ___ in your example and keep each tag or alternative under 121 characters.",
            );
            return;
          }
          try {
            await changeWord(c);
            sessionStorage.removeItem("filters");
            sessionStorage.removeItem("subset");
            close();
            go("notebook/" + c.id);
          } catch {
            E("Could not save. Try again.");
          }
        }}
      >
        {Object.entries({
          "Word or expression": w?.target,
          Type: w?.type,
          Category: w?.topic || "My words",
          Tags: w?.tags.join(", "),
          "English definition": w?.definition,
          Example: w?.exampleTemplate,
          "Chinese hint": w?.zhHint,
          Alternatives: w?.aliases.join(", "),
        }).map(([k, v]) => (
          <label key={k}>
            {k}
            {["Tags", "Alternatives"].includes(k)
              ? " (comma separated)"
              : k === "Example"
                ? " (use ___ for the answer)"
                : ""}
            {k === "Type" ? (
              <select name={k} defaultValue={v || "Noun"}>
                {types.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            ) : (
              <input
                list={k === "Category" ? "topics" : undefined}
                name={k}
                defaultValue={v || ""}
                required={!["Tags", "Chinese hint", "Alternatives"].includes(k)}
                maxLength={
                  k === "Example"
                    ? 500
                    : k === "Chinese hint"
                      ? 300
                      : ["Category", "Word or expression"].includes(k)
                        ? 120
                        : 1000
                }
              />
            )}
          </label>
        ))}
        <datalist id="topics">
          {topics.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </datalist>
        <p>
          <small>
            Changes stay in this browser. Renaming a word replaces its artwork
            with a text clue and closes any round containing it.
          </small>
        </p>
        {error && <p role="alert">{error}</p>}
        <button className="primary">Save word</button>
      </form>
    </article>
  );
}
function BulkImport({
  close,
  viewCategory,
}: {
  close: () => void;
  viewCategory: (category: string) => void;
}) {
  const [category, setCategory] = useState("");
  const [tags, setTags] = useState("");
  const [source, setSource] = useState("");
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [ignored, setIgnored] = useState(0);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [complete, setComplete] = useState(false);
  const [copied, setCopied] = useState(false);
  const prompt =
    "Turn all vocabulary from this conversation into a single Markdown table for Wordpop. Use exactly these headers: Word | Type | English definition | 中文 | Example. Include one word or expression per row, part of speech (Noun, Verb, Adjective, Adverb, Phrase or Other), a concise English definition, Traditional Chinese translation, and a natural English sentence containing the exact word or expression. Include distinct senses as separate rows. Remove duplicates. Output only the table, with no introduction or additional sections.";
  function inspect() {
    const parsed = parseVocabulary(source);
    setRows(parsed.rows);
    setIgnored(parsed.ignored);
    setPreview(true);
    setMessage("");
  }
  return (
    <article className="bulk-import">
      <div className="between">
        <h2>Bulk import</h2>
        <button onClick={close} aria-label="Close">
          <X />
        </button>
      </div>
      <p>
        Paste a vocabulary list from GPT, including Markdown tables with English
        meanings, Chinese hints or example sentences.
      </p>
      <div className="import-prompt">
        <div>
          <strong>Import from GPT</strong>
          <p>
            Copy this prompt into your vocabulary conversation, then paste GPT's
            table below.
          </p>
        </div>
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(prompt);
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? "Copied!" : "Copy GPT prompt"}
        </button>
        <details>
          <summary>View prompt</summary>
          <textarea
            aria-label="GPT import prompt"
            readOnly
            value={prompt}
            onFocus={(e) => e.currentTarget.select()}
          />
        </details>
      </div>
      <div className="bulk-fields">
        <label>
          Category for all words
          <input
            list="import-topics"
            value={category}
            disabled={busy || complete}
            maxLength={120}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="e.g. House of Cards"
          />
        </label>
        <datalist id="import-topics">
          {topics.map((topic) => (
            <option key={topic} value={topic} />
          ))}
        </datalist>
        <label>
          Shared tags (optional)
          <input
            value={tags}
            disabled={busy || complete}
            onChange={(e) => setTags(e.target.value)}
            placeholder="e.g. TV, Politics"
          />
        </label>
      </div>
      <label>
        Vocabulary list
        <textarea
          value={source}
          disabled={busy}
          onChange={(e) => {
            setSource(e.target.value);
            setPreview(false);
            setComplete(false);
            setMessage("");
          }}
          placeholder={
            "| Word | 中文 | Meaning | Example |\n| --- | --- | --- | --- |\n| resilient | 有韌性的 | able to recover quickly | She is resilient. |\n\nOr: come across — find by chance"
          }
          rows={8}
          maxLength={250000}
        />
      </label>
      <div className="row">
        <button
          className="primary"
          disabled={!source.trim() || busy}
          onClick={() => {
            setComplete(false);
            inspect();
          }}
        >
          Preview import
        </button>
        <small>
          Markdown tables, tab-separated rows, and word — meaning lists
        </small>
      </div>
      {preview && (
        <section className="bulk-preview">
          <div className="between">
            <h3>{rows.length} vocabulary entries</h3>
            <small>{ignored} duplicate or unrecognized lines skipped</small>
          </div>
          {rows.length > 0 ? (
            <div className="bulk-rows">
              {rows.map((row, i) => (
                <div className="bulk-row" key={i}>
                  <div>
                    <strong>{row.target}</strong> <small>{row.type}</small>
                    <div>
                      {row.definition}{" "}
                      {row.zhHint && <small>· {row.zhHint}</small>}
                    </div>
                    <small>{row.exampleTemplate}</small>
                  </div>
                  <button
                    aria-label={"Exclude " + row.target}
                    disabled={busy || complete}
                    onClick={() =>
                      setRows(rows.filter((_, index) => index !== i))
                    }
                  >
                    <X />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p>
              No usable entries found. Include an English definition or an
              example containing the word.
            </p>
          )}
          <p>
            <small>
              Identical words and meanings within the same category are skipped.
              Entries without a usable example use a definition clue. Existing
              progress is retained.
            </small>
          </p>
          <div className="row">
            <button
              className="primary"
              disabled={busy || complete || !category.trim() || !rows.length}
              onClick={async () => {
                setBusy(true);
                setMessage("");
                try {
                  const sharedTags = tags
                    .split(",")
                    .map((tag) => tag.trim())
                    .filter(Boolean);
                  const result = await importWords(
                    rows.map((row) => ({
                      ...row,
                      id: crypto.randomUUID(),
                      topic: category.trim(),
                      aliases: [],
                      tags: [...new Set([...sharedTags, ...row.tags])],
                      removed: false,
                    })),
                  );
                  setComplete(true);
                  setMessage(
                    `${result.added} imported · ${result.duplicates} already in this category.`,
                  );
                } catch {
                  setMessage(
                    "Import failed. Check the field lengths and try again.",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? "Importing…" : `Import ${rows.length} words`}
            </button>
            {complete && (
              <button onClick={() => viewCategory(category.trim())}>
                View category <ArrowRight />
              </button>
            )}
          </div>
        </section>
      )}
      {message && <p role="status">{message}</p>}
    </article>
  );
}

function Detail({ w }: { w: Word }) {
  const { notes, attempts, cards, prefs } = useData(),
    [editing, E] = useState(false),
    [hide, H] = useState(false),
    n = notes.get(w.id),
    card = cards.get(w.id);
  if (editing) return <Editor w={w} close={() => E(false)} />;
  return (
    <div className="detail">
      <div className="between">
        <a href="#/notebook">← Notebook</a>
        <button onClick={() => H(!hide)}>
          {hide ? "Reveal English" : "Hide English"}
        </button>
      </div>
      <article>
        <Media w={w} hideText={hide} />
        {hide ? (
          <p>{w.exampleTemplate}</p>
        ) : (
          <>
            <Explain w={w} />
            <p>{w.second}</p>
            <small>{[w.topic, ...w.tags].join(" · ")}</small>
            {w.aliases.length > 0 && (
              <p>Also accepted · {w.aliases.join(", ")}</p>
            )}
          </>
        )}
        {prefs.mandarin && w.zhHint && (
          <details>
            <summary>中文提示</summary>
            {w.zhHint}
          </details>
        )}
        <Notes w={w} />
        <button
          aria-pressed={n?.challenge ?? !!w.zhHint}
          onClick={() =>
            edit(w.id, { challenge: !(n?.challenge ?? !!w.zhHint) })
          }
        >
          Challenge
        </button>
        <p>Next review · {card ? date(card.dueAt, prefs) : "Unscheduled"}</p>
        <details>
          <summary>Recent attempts</summary>
          {attempts
            .filter((a) => a.wordId === w.id)
            .slice(-8)
            .reverse()
            .map((a) => (
              <p key={a.id}>
                {date(a.at, prefs)} · {a.result}
              </p>
            ))}
        </details>
        <div className="row">
          <button className="primary" onClick={() => start([w.id])}>
            Practice this
          </button>
          <button onClick={() => E(true)}>
            <PenLine />
            Edit
          </button>
          <button
            onClick={async () => {
              if (
                confirm(
                  "Remove this word from practice and Notebook? Its history stays archived. Any open round containing it will close.",
                )
              ) {
                await changeWord({
                  id: w.id,
                  type: w.type as Change["type"],
                  removed: true,
                  target: w.target,
                  exampleTemplate: w.exampleTemplate,
                  definition: w.definition,
                  topic: w.topic,
                  tags: w.tags,
                  aliases: w.aliases,
                  zhHint: w.zhHint,
                });
                go("notebook");
              }
            }}
          >
            <Trash2 />
            Remove
          </button>
        </div>
      </article>
    </div>
  );
}
const blank = { q: "", sort: "A–Z", facets: {} as Record<string, string[]> };
function Notebook({ id }: { id?: string }) {
  const { notes, cards, attempts, prefs } = useData();
  const [filter, F] = useState<typeof blank>(
      () => JSON.parse(sessionStorage.getItem("filters") || "null") || blank,
    ),
    [subset, S] = useState<string[] | null>(() =>
      JSON.parse(sessionStorage.getItem("subset") || "null"),
    ),
    [chosen, C] = useState<string[]>([]),
    [expanded, B] = useState(false),
    [hide, H] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    sessionStorage.setItem("filters", JSON.stringify(filter));
  }, [filter]);
  useEffect(() => {
    if (id) return;
    scrollTo(0, Number(sessionStorage.getItem("scroll")));
    function key(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        ref.current?.focus();
      }
    }
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [id]);
  if (id === "import")
    return (
      <BulkImport
        close={() => go("notebook")}
        viewCategory={(category) => {
          F({ ...blank, facets: { Category: [category] } });
          S(null);
          C([]);
          sessionStorage.removeItem("subset");
          go("notebook");
        }}
      />
    );
  if (id === "new") return <Editor close={() => go("notebook")} />;
  if (id && words.some((w) => w.id === id))
    return <Detail key={id} w={find(id)} />;
  const { q, sort, facets } = filter;
  const tags = [...new Set(words.flatMap((w) => w.tags))];
  const options: Record<string, string[]> = {
    Category: topics,
    Tags: tags,
    Type: types,
    Media: ["Photo", "Animation", "Illustration", "Context"],
    State: ["Unseen", "Learning", "Review", "Mastered"],
  };
  const flags = ["Saved", "Due now", "Has notes", "Missed", "Challenge"];
  function toggle(k: string, v: string) {
    const old = facets[k] || [];
    F({
      ...filter,
      facets: {
        ...facets,
        [k]: old.includes(v) ? old.filter((x) => x !== v) : [...old, v],
      },
    });
  }
  function clear() {
    F(blank);
    S(null);
    sessionStorage.removeItem("subset");
    C([]);
  }
  const missed = (id: string) =>
    attempts.filter((a) => a.wordId === id && a.result === "Miss").length;
  const score = (id: string) => {
    const c = cards.get(id);
    return c?.firstCount ? c.correctCount / c.firstCount : 2;
  };
  const matches = words
    .map((w) => {
      const c = cards.get(w.id),
        n = notes.get(w.id),
        r = rank(w, q, n?.note);
      const fields: Record<string, string[]> = {
        Category: [w.topic],
        Tags: w.tags,
        Type: [w.type],
        Media: [w.media.kind],
        State: [state(c)],
      };
      const checks: Record<string, boolean> = {
        Saved: !!n?.saved,
        "Due now": !!c && c.dueAt <= Date.now(),
        "Has notes": !!n?.note,
        Missed: !!missed(w.id),
        Challenge: n?.challenge ?? !!w.zhHint,
      };
      return {
        w,
        c,
        r,
        ok:
          (!subset || subset.includes(w.id)) &&
          r < 4 &&
          Object.entries(facets).every(
            ([k, vs]) =>
              !vs.length ||
              (fields[k] ? vs.some((v) => fields[k].includes(v)) : checks[k]),
          ),
      };
    })
    .filter((x) => x.ok)
    .sort(
      (a, b) =>
        a.r - b.r ||
        (sort === "Earliest due"
          ? (a.c?.dueAt ?? Infinity) - (b.c?.dueAt ?? Infinity)
          : sort === "Most missed"
            ? missed(b.w.id) - missed(a.w.id)
            : sort === "Recently studied"
              ? (b.c?.lastAt || 0) - (a.c?.lastAt || 0)
              : sort === "Lowest accuracy"
                ? score(a.w.id) - score(b.w.id)
                : 0) ||
        a.w.target.localeCompare(b.w.target),
    );
  const ids = matches.map((x) => x.w.id),
    selected = ids.filter((x) => chosen.includes(x));
  return (
    <>
      <div className="between">
        <h1>Notebook</h1>
        <div className="row">
          <button className="primary" onClick={() => go("notebook/import")}>
            <Plus />
            Bulk import
          </button>
          <button onClick={() => go("notebook/new")}>
            <Plus />
            Add word
          </button>
        </div>
      </div>
      <div className="row collections">
        {["Everyday", "House of Cards", "Top 20", "Useful", "Spelling"].map(
          (x) => (
            <button
              key={x}
              aria-pressed={!!facets.Tags?.includes(x)}
              onClick={() =>
                F({
                  ...filter,
                  facets: {
                    ...facets,
                    Tags: facets.Tags?.includes(x) ? [] : [x],
                  },
                })
              }
            >
              {x}
            </button>
          ),
        )}
      </div>
      <div className="row search">
        <Search />
        <input
          ref={ref}
          type="search"
          aria-label="Search notebook"
          value={q}
          placeholder="Search words, examples, tags or notes…"
          onChange={(e) => F({ ...filter, q: e.target.value })}
        />
        {q && (
          <button
            aria-label="Clear search"
            onClick={() => F({ ...filter, q: "" })}
          >
            <X />
          </button>
        )}
        <button onClick={() => B(!expanded)}>
          <SlidersHorizontal />
          Filters
        </button>
      </div>
      <div className="row">
        {flags.map((x) => (
          <button
            key={x}
            aria-pressed={!!facets[x]?.length}
            onClick={() => toggle(x, x)}
          >
            {x}
          </button>
        ))}
        <button aria-pressed={hide} onClick={() => H(!hide)}>
          Hide English
        </button>
      </div>
      {expanded && (
        <article>
          {Object.entries(options).map(([k, vs]) => (
            <div className="row" key={k}>
              <b>{k}</b>
              {vs.map((v) => (
                <button
                  key={v}
                  aria-pressed={!!facets[k]?.includes(v)}
                  onClick={() => toggle(k, v)}
                >
                  {v}
                </button>
              ))}
            </div>
          ))}
        </article>
      )}
      <div className="row">
        {subset && (
          <button onClick={clear}>
            Round <X />
          </button>
        )}
        {Object.entries(facets).flatMap(([k, vs]) =>
          vs.map((v) => (
            <button key={k + v} onClick={() => toggle(k, v)}>
              {v}
              <X />
            </button>
          )),
        )}
        {(q || subset || Object.values(facets).some((a) => a.length > 0)) && (
          <button onClick={clear}>Clear all</button>
        )}
      </div>
      <div className="between toolbar">
        <b aria-live="polite">{ids.length} words</b>
        <select
          aria-label="Sort"
          value={sort}
          onChange={(e) => F({ ...filter, sort: e.target.value })}
        >
          {[
            "A–Z",
            "Earliest due",
            "Most missed",
            "Recently studied",
            "Lowest accuracy",
          ].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <button
          className="primary"
          disabled={!ids.length}
          onClick={() => start(selected.length ? selected : ids)}
        >
          Practice {selected.length || "results"} <ArrowRight />
        </button>
      </div>
      {!ids.length ? (
        <p>No matches. Try clearing your filters.</p>
      ) : (
        <article className="list">
          <div className="columns">
            <span>Word</span>
            <span>Type</span>
            <span>Situation</span>
            <span>State</span>
            <span>Next review</span>
            <span>Recall</span>
          </div>
          {matches.map(({ w, c }) => (
            <div className="item" key={w.id}>
              <input
                aria-label={"Select " + (hide ? w.id : w.target)}
                type="checkbox"
                checked={chosen.includes(w.id)}
                onChange={(e) =>
                  C(
                    e.target.checked
                      ? [...chosen, w.id]
                      : chosen.filter((x) => x !== w.id),
                  )
                }
              />
              <a
                href={"#/notebook/" + w.id}
                onClick={() =>
                  sessionStorage.setItem("scroll", String(scrollY))
                }
              >
                {w.media.path ? (
                  <img alt="" loading="lazy" src={base + w.media.poster} />
                ) : (
                  <BookOpen />
                )}
                <b>{hide ? "Reveal" : w.target}</b>
                <span>{w.type}</span>
                <span>{w.topic}</span>
                <span>{state(c)}</span>
                <span>{c ? date(c.dueAt, prefs) : "—"}</span>
                <span>
                  {score(w.id) > 1 ? "—" : Math.round(score(w.id) * 100) + "%"}
                </span>
              </a>
              <HeartButton id={w.id} />
            </div>
          ))}
        </article>
      )}
    </>
  );
}
function Progress() {
  const { attempts, cards, prefs } = useData(),
    [range, R] = useState(7),
    now = today(prefs),
    { count, activity, streak, first } = metrics(attempts, now);
  const ratio = (a: typeof first, comm = false) =>
    a.length
      ? Math.round((100 * accuracy(a, comm)) / a.length) +
        "% · " +
        accuracy(a, comm) +
        "/" +
        a.length
      : "No attempts yet";
  const days = Array.from({ length: range }, (_, i) =>
    DateTime.fromISO(now, { zone: "UTC" })
      .minus({ days: range - 1 - i })
      .toISODate()!,
  );
  const values = days.map((d) => activity.get(d)?.size || 0);
  const times = first
      .filter((a) => a.result === "Target" && a.elapsedActiveMs != null)
      .map((a) => a.elapsedActiveMs!)
      .sort((a, b) => a - b),
    mid = Math.floor(times.length / 2);
  const weak = words
    .map((w) => ({
      w,
      n: attempts.filter((a) => a.wordId === w.id && a.result === "Miss")
        .length,
    }))
    .filter((x) => x.n)
    .sort((a, b) => b.n - a.n)
    .slice(0, 3);
  return (
    <>
      <h1>Progress</h1>
      <p>Study days follow {prefs.timezone}.</p>
      <div className="stats">
        {Object.entries({
          Today: count + " / " + prefs.goal,
          "Day streak": streak,
          "Due now": words.filter((w) => cards.get(w.id)?.dueAt! <= Date.now())
            .length,
          Mastered:
            words.filter((w) => state(cards.get(w.id)) === "Mastered").length +
            " / " +
            words.length,
          "First-try recall": ratio(first),
          Communication: ratio(first, true),
          "Median recall time": times.length
            ? (
                (times[mid] + times[Math.floor((times.length - 1) / 2)]) /
                2000
              ).toFixed(1) +
              " s · n=" +
              times.length
            : "No timed recalls",
        }).map(([k, v]) => (
          <article key={k}>
            <small>{k}</small>
            <h3>{v}</h3>
          </article>
        ))}
      </div>
      <details>
        <summary>How these numbers work</summary>Today counts distinct words
        attempted without skipping. A streak counts consecutive active dates
        including yesterday if today is still open. Due cards are ready for
        review. Mastered cards reached stage four or five. Recall counts unaided
        targets on each word's first eligible attempt per day, including hints
        and skips in the denominator. Communication also credits unaided
        alternatives. Median time uses timed correct first attempts only.
      </details>
      <article>
        <div className="between">
          <h2>Activity</h2>
          <select
            aria-label="Date range"
            value={range}
            onChange={(e) => R(+e.target.value)}
          >
            {[7, 30, 90].map((n) => (
              <option key={n} value={n}>
                {n} days
              </option>
            ))}
          </select>
        </div>
        <div className="chart">
          {days.map((d, i) => (
            <div
              title={d + " · " + values[i]}
              key={d}
              style={{
                height: (values[i] / Math.max(1, ...values)) * 100 + "%",
              }}
            />
          ))}
        </div>
        <div className="between">
          <small>{days[0]}</small>
          <small>Today</small>
        </div>
        <details>
          <summary>Daily word counts</summary>
          <table>
            <tbody>
              {days.map((d, i) => (
                <tr key={d}>
                  <th>{d}</th>
                  <td>{values[i]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </article>
      {weak.length > 0 && (
        <article>
          <h2>Most missed</h2>
          {weak.map(({ w, n }) => (
            <a key={w.id} href={"#/notebook/" + w.id}>
              {w.target} · {n} misses <ChevronRight />
            </a>
          ))}
          <button onClick={() => start(weak.map((x) => x.w.id))}>
            Focused practice
          </button>
        </article>
      )}
      <article>
        <h2>Recall by situation</h2>
        {topics.map((t) => (
          <button
            className="topic"
            key={t}
            onClick={() =>
              openList(words.filter((w) => w.topic === t).map((w) => w.id))
            }
          >
            {t}
            <small>
              {ratio(first.filter((a) => find(a.wordId).topic === t))}
            </small>
          </button>
        ))}
      </article>
    </>
  );
}
function download(name: string, text: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([text], {
      type: name.endsWith("csv")
        ? "text/csv;charset=utf-8"
        : "application/json",
    }),
  );
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 3000);
}
async function exportData() {
  const b = await backup();
  download("wordpop-" + b.exportedAt + ".json", JSON.stringify(b));
  await db.settings.update("prefs", { exportedAt: b.exportedAt });
}
function Preferences() {
  const { prefs: p, notes } = useData(),
    [file, L] = useState<Backup | null>(null),
    [message, M] = useState(""),
    [storage, D] = useState("Browser storage"),
    [voices, V] = useState(synth?.getVoices() || []);
  useEffect(() => {
    navigator.storage
      ?.persisted?.()
      .then((x) => D(x ? "Persistent storage" : "Standard browser storage"));
    const f = () => V(synth.getVoices());
    synth?.addEventListener("voiceschanged", f);
    return () => synth?.removeEventListener("voiceschanged", f);
  }, []);
  function set(v: Partial<Prefs>) {
    db.settings.update("prefs", v);
  }
  function csv() {
    const quote = (x: string) =>
      '"' +
      (/^[\s]*[=+@-]|^[\t\r\n]/.test(x) ? "'" : "") +
      x.replaceAll('"', '""') +
      '"';
    download(
      "wordpop.csv",
      "\ufeff" +
        [
          [
            "Word",
            "Category",
            "Tags",
            "Definition",
            "Example",
            "Hint",
            "Saved",
            "Note",
          ],
          ...words.map((w) => [
            w.target,
            w.topic,
            w.tags.join(", "),
            w.definition,
            example(w),
            w.zhHint || "",
            String(!!notes.get(w.id)?.saved),
            notes.get(w.id)?.note || "",
          ]),
        ]
          .map((row) => row.map(quote).join(","))
          .join("\r\n"),
    );
  }
  return (
    <section className="detail">
      <article className="editor">
        <label>
          Daily goal
          <select
            value={p.goal}
            onChange={(e) => set({ goal: +e.target.value })}
          >
            {[5, 10, 15, 20].map((n) => (
              <option key={n} value={n}>
                {n} words
              </option>
            ))}
          </select>
        </label>
        <label>
          Theme
          <select
            value={p.theme}
            onChange={(e) => set({ theme: e.target.value as Prefs["theme"] })}
          >
            {["system", "light", "dark"].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label>
          Study timezone · future attempts only
          <select
            value={p.timezone}
            onChange={(e) => set({ timezone: e.target.value })}
          >
            {[
              ...new Set([
                p.timezone,
                "UTC",
                ...Intl.supportedValuesOf("timeZone"),
              ]),
            ].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label>
          US English voice
          <select
            disabled={!synth}
            value={p.voice}
            onChange={(e) => set({ voice: e.target.value })}
          >
            <option value="">Automatic</option>
            {voices
              .filter((v) => v.lang === "en-US")
              .map((v) => (
                <option key={v.voiceURI}>{v.name}</option>
              ))}
          </select>
        </label>
        <label>
          Speech rate · {p.rate}×
          <input
            type="range"
            min=".5"
            max="2"
            step=".1"
            value={p.rate}
            onChange={(e) => set({ rate: +e.target.value })}
          />
        </label>
        <div className="row">
          <button
            aria-pressed={p.mandarin}
            onClick={() => set({ mandarin: !p.mandarin })}
          >
            {p.mandarin ? "Optional 中文提示" : "English only"}
          </button>
          <button
            aria-pressed={p.motion}
            onClick={() => set({ motion: !p.motion })}
          >
            Motion {p.motion ? "on" : "off"}
          </button>
        </div>
      </article>
      <article>
        <h2>{storage}</h2>
        <p>
          Progress, edits and notes stay in this browser on this site. Other
          projects sharing this origin can access storage. Avoid sensitive
          notes. Clearing site data erases records. Persistent storage helps
          prevent automatic eviction.
        </p>
        <div className="row">
          <button
            disabled={!navigator.storage?.persist}
            onClick={async () =>
              D(
                (await navigator.storage.persist())
                  ? "Persistent storage"
                  : "Persistence declined",
              )
            }
          >
            Request persistence
          </button>
          <button className="primary" onClick={exportData}>
            Export backup
          </button>
          <button onClick={csv}>Export CSV</button>
        </div>
        <h3>Restore or reset</h3>
        <p>Export a backup first. Restoring replaces all current records.</p>
        <input
          aria-label="Restore JSON"
          type="file"
          accept=".json"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            L(null);
            M("");
            if (!f) return;
            try {
              if (f.size > 25000000) throw Error();
              L(snapshot.parse(JSON.parse(await f.text())));
            } catch {
              M(
                "Invalid or unsupported backup (25 MB maximum). No records changed.",
              );
            }
          }}
        />
        {file && (
          <>
            <p>
              {new Date(file.exportedAt).toLocaleString()} ·{" "}
              {file.attempts.length} attempts · {file.notebook.length} notebook
              records · {file.settings[0].changes.length} word changes
            </p>
            <button
              onClick={async () => {
                if (confirm("Replace all records with this backup?")) {
                  try {
                    await replace(file);
                    sessionStorage.removeItem("filters");
                    sessionStorage.removeItem("subset");
                    location.reload();
                  } catch {
                    M("Restore failed. No records changed.");
                  }
                }
              }}
            >
              Restore backup
            </button>
          </>
        )}
        <p role="alert">{message}</p>
        <button
          onClick={async () => {
            if (
              confirm(
                "Delete all progress, notes and custom words? Export first to keep a copy.",
              )
            ) {
              await replace();
              sessionStorage.removeItem("filters");
              sessionStorage.removeItem("subset");
              location.href = "#/practice";
              location.reload();
            }
          }}
        >
          Reset data
        </button>
      </article>
      <article>
        <h3>Removed words</h3>
        {p.changes
          .filter((c) => c.removed)
          .map((c) => (
            <button
              key={c.id}
              onClick={() => changeWord({ ...c, removed: false })}
            >
              Restore {c.target}
            </button>
          ))}
        <a href={base + "credits.html"}>
          Artwork credits <ChevronRight />
        </a>
      </article>
    </section>
  );
}
