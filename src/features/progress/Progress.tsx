import { useState } from "react";
import { DateTime } from "luxon";
import { ChevronRight } from "lucide-react";
import {
  words,
  find,
  topics,
  metrics,
  accuracy,
  state,
  targets,
} from "../../domain/core";
import { queue } from "../../domain/exercises";
import { skillOf } from "../../domain/scheduling";
import { dueWords } from "../../domain/plan";
import { useData } from "../../app/context";
import { openList } from "../../app/navigation";
import { today } from "../../ui/format";
import { start } from "../practice/round";

export function Progress() {
  const { attempts, cards, recognition, prefs, notes } = useData(),
    [range, R] = useState(7),
    [over, O] = useState<number>(),
    [picked, K] = useState<string>(),
    now = today(prefs),
    {
      fresh: newToday,
      reviewed: oldToday,
      streak,
      first,
      activity,
    } = metrics(attempts, now, notes.values());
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
  // The bars count as the boxes above do.
  const on = (d: string) => activity.get(d)?.fresh ?? [],
    reviewed = (d: string) => activity.get(d)?.reviewed ?? [];
  // Typed at some point; choosing its meaning does not show that.
  const right = new Set(
    attempts
      .filter(
        (a) =>
          skillOf(a) === "recall" && ["Target", "Assisted"].includes(a.result),
      )
      .map((a) => a.wordId),
  );
  const values = days.map((d) => on(d).length),
    reviews = days.map((d) => reviewed(d).length),
    tallest = Math.max(1, ...values.map((n, i) => n + reviews[i]));
  const named = (d: string) => DateTime.fromISO(d).toFormat("ccc d LLL");
  const tip = (i: number) =>
    named(days[i]) +
    ": " +
    values[i] +
    (values[i] === 1 ? " new word, " : " new words, ") +
    reviews[i] +
    " reviewed";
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
          "New today": newToday + " / " + targets(prefs).fresh,
          "Reviewed today": oldToday + " / " + targets(prefs).review,
          "Day streak": streak,
          "Due now": dueWords(words, queue(cards, recognition), Date.now())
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
        <summary>How these numbers work</summary>New today counts words studied
        for the first time, without skipping; Reviewed today counts words first
        studied on an earlier day, or given a status by hand before you
        practised them. A streak counts consecutive active dates including
        yesterday if today is still open. Due cards are ready for review. A card
        is mastered once FSRS expects you to remember it for 30 days and your
        last recall was unaided. Recall counts unaided targets on each word's
        first eligible attempt per day, including hints and skips in the
        denominator. Communication also credits unaided alternatives. Median
        time uses timed correct first attempts only. The chart counts new words
        and reviews the same way, so a word you got wrong counts too; it has a
        dashed outline until you type it correctly, hints allowed. A status you
        set by hand on a word’s page counts towards Mastered.
      </details>
      <article>
        <div className="between">
          <h2>New words and reviews</h2>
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
        <div className="row legend">
          <small>
            <i /> New
          </small>
          <small>
            <i className="review" /> Reviewed
          </small>
        </div>
        <div className="chart" onMouseLeave={() => O(undefined)}>
          {/* The whole column answers, so a day with no words does too. */}
          {days.map((d, i) => (
            <span
              key={d}
              tabIndex={0}
              role="button"
              aria-label={tip(i)}
              aria-pressed={picked === d}
              onMouseEnter={() => O(i)}
              onClick={() => {
                O(i);
                K(d);
              }}
              onKeyDown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                K(d);
              }}
              onFocus={() => O(i)}
              onBlur={() => O(undefined)}
            >
              <i
                className="review"
                style={{ height: (reviews[i] / tallest) * 100 + "%" }}
              />
              <i style={{ height: (values[i] / tallest) * 100 + "%" }} />
            </span>
          ))}
          {over !== undefined && over < days.length && (
            // Slides from left-aligned to right-aligned, so it stays on screen.
            <p
              aria-hidden="true"
              style={{
                left: ((over + 0.5) / days.length) * 100 + "%",
                transform: `translateX(-${((over + 0.5) / days.length) * 100}%)`,
              }}
            >
              {tip(over)}
            </p>
          )}
        </div>
        <div className="between">
          <small>{days[0]}</small>
          <small>Today</small>
        </div>
        {picked && days.includes(picked) ? (
          <div role="region" aria-label="Words that day">
            <h3>{named(picked)}</h3>
            {[...on(picked), ...reviewed(picked)].some(
              (id) => !right.has(id),
            ) && <small>Dashed: not right yet.</small>}
            {(
              [
                ["New", on(picked)],
                ["Reviewed", reviewed(picked)],
              ] as const
            ).map(([name, ids]) => (
              <div key={name} className="group">
                <p>
                  <b>
                    {name} · {ids.length}
                  </b>
                </p>
                <div className="row learned">
                  {ids.map((id) => {
                    const unsure = !right.has(id),
                      mark = unsure
                        ? { className: "unsure", title: "Not right yet" }
                        : {},
                      label = (
                        <>
                          {find(id)?.target ?? "Unavailable word"}
                          {unsure && (
                            <span className="sr-only">, not right yet</span>
                          )}
                        </>
                      );
                    return words.some((w) => w.id === id) ? (
                      <a key={id} href={"#/notebook/" + id} {...mark}>
                        {label}
                      </a>
                    ) : (
                      // A removed word has no page to open.
                      <span key={id} {...mark}>
                        {label}
                      </span>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <small>Click a bar to see that day’s words.</small>
        )}
        <details>
          <summary>Words each day</summary>
          <table>
            <thead>
              <tr>
                <th>Day</th>
                <th>New</th>
                <th>Reviewed</th>
              </tr>
            </thead>
            <tbody>
              {days.map((d, i) => (
                <tr key={d}>
                  <th>{d}</th>
                  <td>{values[i]}</td>
                  <td>{reviews[i]}</td>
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
