import { words } from "../../domain/core";
import { queue } from "../../domain/exercises";
import { categories, dueWords, NEW_PER_ROUND } from "../../domain/plan";
import { useData } from "../../app/context";
import { fabric } from "../../ui/Tape";
import { start } from "../practice/round";

export function Learn() {
  const { cards, recognition, prefs } = useData();
  const queued = queue(cards, recognition),
    now = Date.now(),
    due = dueWords(words, queued, now).length,
    groups = categories(words, queued);
  return (
    <div className="learn">
      <h1>Learn</h1>
      <p>Each round introduces up to {NEW_PER_ROUND} new words.</p>
      {due > prefs.goal * 2 && (
        <p role="status">
          {due} words are waiting for review. Clearing them first will help you
          keep what you learn.
        </p>
      )}
      {groups.map((c) => (
        <button
          key={c.name}
          className="patch"
          {...fabric(c.name)}
          onClick={() => start(c.fresh.slice(0, NEW_PER_ROUND), "Daily")}
        >
          {c.name}
          <small>
            {c.fresh.length} of {c.total} new
          </small>
        </button>
      ))}
      {!groups.length && <p>You have started every word. Keep reviewing.</p>}
    </div>
  );
}
