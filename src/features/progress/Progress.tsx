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
} from "../../domain/core";
import { queue } from "../../domain/exercises";
import { dueWords } from "../../domain/plan";
import { useData } from "../../app/context";
import { openList } from "../../app/navigation";
import { today } from "../../ui/format";
import { start } from "../practice/round";

export function Progress() {
  const { attempts, cards, recognition, prefs } = useData(),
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
        <summary>How these numbers work</summary>Today counts distinct words
        attempted without skipping. A streak counts consecutive active dates
        including yesterday if today is still open. Due cards are ready for
        review. A card is mastered once FSRS expects you to remember it for 30
        days and your last recall was unaided. Recall counts unaided targets on
        each word's first eligible attempt per day, including hints and skips in
        the denominator. Communication also credits unaided alternatives. Median
        time uses timed correct first attempts only.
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
