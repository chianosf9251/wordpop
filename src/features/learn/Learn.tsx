import { useState } from "react";
import { words, targets } from "../../domain/core";
import { queue } from "../../domain/exercises";
import { categories, dueWords, NEW_PER_ROUND } from "../../domain/plan";
import { useData } from "../../app/context";
import { fabric, parts, toneOf } from "../../ui/Tape";
import { start } from "../practice/round";
import { scenesIn, search, SceneCards, SceneList } from "../talk/SceneList";
import { useFinished } from "../talk/finished";
import { go } from "../../app/navigation";

/** The category named in the address, which may have been typed by hand. */
function named(part: string) {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

/** Two ways to learn the same categories: word rounds and conversations. */
export function Learn({ tab, topic }: { tab?: string; topic?: string }) {
  const { cards, recognition, prefs } = useData();
  const queued = queue(cards, recognition),
    now = Date.now(),
    due = dueWords(words, queued, now).length,
    groups = categories(words, queued, true);
  const talking = tab === "talk";
  const past = useFinished();
  const [query, Q] = useState("");
  // A search covers both tabs, so changing tab or category ends it.
  const page = `${tab}/${topic}`;
  const [searched, W] = useState(page);
  if (searched !== page) {
    W(page);
    Q("");
  }
  const [part, P] = useState(sessionStorage.getItem("part") || "");
  const inPart = (topic: string) => !part || toneOf(topic) === part;
  const found = query.trim()
    ? search(query).filter((s) => inPart(s.topic))
    : null;
  const left = (name: string) =>
    scenesIn(name).filter((s) => !past.has(s.id)).length;
  // Conversation categories with something still to do stay on top.
  const inView = groups.filter((c) => inPart(c.name));
  const shown = talking
    ? inView.sort((a, b) => Number(!left(a.name)) - Number(!left(b.name)))
    : inView;

  return (
    <div className="learn">
      <h1>Learn</h1>
      <nav className="row tabs" aria-label="Ways to learn">
        <a
          href="#/learn"
          onClick={() => Q("")}
          aria-current={talking ? undefined : "page"}
        >
          Words
        </a>
        <a
          href="#/learn/talk"
          onClick={() => Q("")}
          aria-current={talking ? "page" : undefined}
        >
          Conversations
        </a>
      </nav>
      <div className="row find">
        <input
          type="search"
          aria-label="Search conversations"
          placeholder="Search conversations, e.g. coffee, manager, meeting…"
          value={query}
          onChange={(e) => Q(e.target.value)}
        />
        {/* A category's own page is already filtered. */}
        {!(talking && topic && !found) && (
          <select
            aria-label="Part of the day"
            value={part}
            onChange={(e) => {
              sessionStorage.setItem("part", e.target.value);
              P(e.target.value);
            }}
          >
            <option value="">All parts of the day</option>
            {parts.map((x) => (
              <option key={x.tone} value={x.tone}>
                {x.name}
              </option>
            ))}
          </select>
        )}
      </div>
      {found ? (
        <div className="talk-list">
          <p role="status">
            {found.length} conversation{found.length === 1 ? "" : "s"} found.
          </p>
          <SceneCards list={found} />
        </div>
      ) : talking && topic ? (
        <SceneList topic={named(topic)} />
      ) : (
        <>
          <p>
            {talking
              ? "Someone speaks, you answer with your words. This does not change your review schedule."
              : `Each round introduces up to ${NEW_PER_ROUND} new words.`}
          </p>
          {!talking && due > targets(prefs).review * 2 && (
            <p role="status">
              {due} words are waiting for review. Clearing them first will help
              you keep what you learn.
            </p>
          )}
          {shown.map((c) => {
            const total = scenesIn(c.name).length;
            return (
              <button
                key={c.name}
                className="patch"
                {...fabric(c.name)}
                disabled={talking ? !total : !c.fresh.length}
                onClick={() =>
                  talking
                    ? go("learn/talk/" + encodeURIComponent(c.name))
                    : start(c.fresh.slice(0, NEW_PER_ROUND), "Daily")
                }
              >
                {c.name}
                <small>
                  {!talking
                    ? c.fresh.length
                      ? `${c.fresh.length} of ${c.total} new`
                      : "All started"
                    : !total
                      ? "No conversations yet"
                      : left(c.name)
                        ? `${left(c.name)} of ${total} to do`
                        : "All finished"}
                </small>
              </button>
            );
          })}
        </>
      )}
    </div>
  );
}
