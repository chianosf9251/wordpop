import { DateTime } from "luxon";
import { find, metrics, words, targets } from "../../domain/core";
import { queue } from "../../domain/exercises";
import {
  categories,
  NEW_PER_ROUND,
  dueWords,
  needsPractice,
  recentlyLearned,
} from "../../domain/plan";
import { useData } from "../../app/context";
import { go } from "../../app/navigation";
import { today } from "../../ui/format";
import { start, startReview } from "../practice/round";
import { daily, fabric } from "../../ui/Tape";

function Words({ title, ids }: { title: string; ids: string[] }) {
  // Removed words keep their history but leave these lists.
  const shown = ids.filter((id) => words.some((w) => w.id === id));
  if (!shown.length) return null;
  return (
    <section>
      <h2>{title}</h2>
      <div className="row">
        {shown.map((id) => (
          <a key={id} href={"#/notebook/" + id}>
            {find(id).target}
          </a>
        ))}
      </div>
    </section>
  );
}

export function Home() {
  const { s, prefs, attempts, cards, recognition, notes } = useData();
  const queued = queue(cards, recognition),
    now = Date.now(),
    date = today(prefs),
    { first, fresh, reviewed, streak, activity } = metrics(
      attempts,
      date,
      notes.values(),
    ),
    goal = targets(prefs),
    due = dueWords(words, queued, now).length,
    active = s && s.phase !== "summary" ? s : undefined;
  const week = Array.from({ length: 7 }, (_, i) => {
    const day = DateTime.fromISO(date, { zone: "UTC" }).minus({ days: 6 - i });
    const x = activity.get(day.toISODate()!);
    return { day, words: x ? x.fresh.length + x.reviewed.length : 0 };
  });
  const most = Math.max(1, ...week.map((d) => d.words));
  const groups = new Map(categories(words, queued).map((c) => [c.name, c]));
  return (
    <div className="home">
      <div className="hello">
        <h1>
          {active
            ? "Pick up where you left off"
            : due
              ? due + (due === 1 ? " word to review" : " words to review")
              : "Learn something new"}
        </h1>
        <div className="row">
          {active ? (
            <button className="primary" onClick={() => go("practice")}>
              Continue, card {active.position + 1} of {active.ids.length}
            </button>
          ) : due ? (
            <button
              className="primary"
              onClick={() => startReview(queued, first)}
            >
              Start review
            </button>
          ) : (
            <button className="primary" onClick={() => go("learn")}>
              Choose new words
            </button>
          )}
        </div>
      </div>
      <h2>Where are you today?</h2>
      <div className="board">
        {daily.map((name) => {
          const c = groups.get(name);
          return (
            c && (
              <button
                key={name}
                className="patch"
                {...fabric(name)}
                onClick={() => start(c.fresh.slice(0, NEW_PER_ROUND), "Daily")}
              >
                <span>{name}</span>
                <small>{c.fresh.length} new</small>
              </button>
            )
          );
        })}
      </div>
      <section>
        <h2>This week</h2>
        <p>
          Today: {fresh} of {goal.fresh} new words, {reviewed} of {goal.review}{" "}
          reviews. Streak: {streak} {streak === 1 ? "day" : "days"}.
        </p>
        <div
          className="week"
          role="img"
          aria-label={week
            .map((d) => d.day.toFormat("ccc") + " " + d.words)
            .join(", ")}
        >
          {week.map((d) => (
            <div
              key={d.day.toISODate()}
              title={d.day.toFormat("ccc") + " · " + d.words}
              style={{ height: (d.words / most) * 100 + "%" }}
            />
          ))}
        </div>
      </section>
      <Words title="Needs more practice" ids={needsPractice(attempts)} />
      <Words title="Recently recalled" ids={recentlyLearned(attempts)} />
    </div>
  );
}
