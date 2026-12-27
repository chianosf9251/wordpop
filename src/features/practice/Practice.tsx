import { useState } from "react";
import { ArrowLeft, SlidersHorizontal, Clock, Target } from "lucide-react";
import {
  type Mode,
  words,
  topics,
  select,
  metrics,
  accuracy,
  results,
  targets,
} from "../../domain/core";
import { queue } from "../../domain/exercises";
import { begin } from "../../data/db";
import { useData } from "../../app/context";
import { go, openList } from "../../app/navigation";
import { today, date } from "../../ui/format";
import { start, startReview } from "./round";
import { dueWords } from "../../domain/plan";
import { Question } from "./Question";

const pages: Record<string, string> = {
  home: "Home",
  learn: "Learn",
  notebook: "Notebook",
  read: "Read",
  talk: "conversation",
  progress: "Progress",
  settings: "Settings",
};

/** The page practice was opened from; Learn if it was opened directly. */
function cameFrom() {
  const hash = sessionStorage.getItem("from");
  if (hash === null) return { path: "learn", name: "Learn" };
  const path = hash.replace(/^#\//, "") || "home";
  const [route, id] = path.split("/");
  // Adding or importing is left behind; the list is the place to return to.
  if (id === "new" || id === "import")
    return { path: "notebook", name: "Notebook" };
  if (route === "notebook" && id) return { path, name: "word" };
  return { path, name: pages[route] || "Home" };
}

export function Practice() {
  const { s, prefs, attempts, notes, ...data } = useData(),
    [show, toggle] = useState(false),
    [mode, M] = useState<Mode>("Daily"),
    [topic, T] = useState(""),
    [type, Y] = useState("");
  const cards = queue(data.cards, data.recognition);
  const back = cameFrom();
  const { first, fresh, reviewed } = metrics(
      attempts,
      today(prefs),
      notes.values(),
    ),
    goal = targets(prefs),
    left = {
      fresh: Math.max(0, goal.fresh - fresh),
      review: Math.max(0, goal.review - reviewed),
    },
    round = attempts.filter((a) => a.sessionId === s?.id),
    now = Date.now();
  const due = dueWords(words, cards, now),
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
  const ids = select(
    pool.filter((w) => mode !== "Daily" || !studied.has(w.id)),
    cards,
    first,
    now,
    left,
    mode,
  );
  const upcoming = pool
    .map((w) => cards.get(w.id)?.dueAt || Infinity)
    .sort((a, b) => a - b)[0];
  const subset = (rs: string[]) =>
    round.filter((a) => rs.includes(a.result)).map((a) => a.wordId);
  return (
    <section className="practice">
      {/* The round stays saved; Continue on Home resumes it. */}
      <button onClick={() => go(back.path)}>
        <ArrowLeft />
        Back to {back.name}
      </button>
      <div className="between heading">
        <div>
          <h2>
            {s?.diagnostic ? "Daily practice" : (s?.mode || mode) + " practice"}
          </h2>
        </div>
        <div className="row">
          <b>
            <Target /> Today: new {fresh}/{goal.fresh}, review {reviewed}/
            {goal.review}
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
              {!left.fresh && !left.review && mode === "Daily"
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
      {/* Starting it closes the round in progress, so not offered during one. */}
      {due.length > 0 && (!s || s.phase === "summary") && (
        <button onClick={() => startReview(cards, first)}>
          Review due words · {due.length}
        </button>
      )}
    </section>
  );
}
