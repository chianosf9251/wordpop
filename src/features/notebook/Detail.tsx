import { useRef, useState } from "react";
import { DateTime } from "luxon";
import { queueCard } from "../../domain/exercises";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  PenLine,
  Trash2,
} from "lucide-react";
import { words, type Change, type Plan, type Word } from "../../domain/core";
import { dueAfter, status, statuses } from "../../domain/status";
import { edit, setPlan } from "../../data/db";
import { useData } from "../../app/context";
import { go } from "../../app/navigation";
import { date, dayOf } from "../../ui/format";
import { Media } from "../../ui/Media";
import { HeartButton } from "../../ui/HeartButton";
import { Explain } from "../../ui/Explain";
import { Notes } from "../../ui/Notes";
import { start } from "../practice/round";
import { Editor } from "./Editor";
import { changeWord } from "../../data/words";

/** The list this word was opened from, or else every word from A to Z. */
function around(id: string) {
  const saved: string[] = JSON.parse(sessionStorage.getItem("order") || "[]");
  const listed = saved.filter((x) => words.some((w) => w.id === x));
  const order = listed.includes(id)
    ? listed
    : [...words]
        .sort((a, b) => a.target.localeCompare(b.target))
        .map((w) => w.id);
  const at = order.indexOf(id);
  return { at, total: order.length, prev: order[at - 1], next: order[at + 1] };
}

export function Detail({ w }: { w: Word }) {
  const { notes, attempts, cards, recognition, prefs } = useData(),
    [editing, E] = useState(false),
    n = notes.get(w.id),
    card = queueCard(cards.get(w.id), recognition.get(w.id)),
    recent = attempts
      .filter((a) => a.wordId === w.id)
      .slice(-8)
      .reverse();
  const known = status(
    cards.get(w.id),
    recognition.get(w.id),
  ) as Plan["status"];
  const due = card
    ? DateTime.fromMillis(card.dueAt, { zone: prefs.timezone }).toISODate()!
    : "";
  const plan = (to: Plan["status"], dueAt: number) =>
    setPlan(w.id, to, dueAt).catch(() => alert("Save failed. Try again."));
  const { at, total, prev, next } = around(w.id);
  // Typing changes the date a digit at a time, so it is saved on Enter or on
  // leaving the box; a date picked from the calendar is saved at once.
  const typing = useRef(false);
  function reschedule(input: HTMLInputElement) {
    typing.current = false;
    const day = DateTime.fromISO(input.value, { zone: prefs.timezone });
    // A half-typed year is not a date yet.
    if (!day.isValid || day.year < 2000) input.value = due;
    else if (input.value !== due)
      plan(known === "Newly discovered" ? "Learning" : known, day.toMillis());
  }
  if (editing) return <Editor w={w} close={() => E(false)} />;
  return (
    <div className="detail">
      <div className="between">
        <button onClick={() => go("notebook")}>
          <ArrowLeft />
          Back to Notebook
        </button>
        <div className="row">
          <button disabled={!prev} onClick={() => go("notebook/" + prev)}>
            <ChevronLeft />
            Previous
          </button>
          <small>
            {at + 1} of {total}
          </small>
          <button disabled={!next} onClick={() => go("notebook/" + next)}>
            Next
            <ChevronRight />
          </button>
        </div>
      </div>
      <article>
        {w.media.path && <Media w={w} />}
        {/* With no picture, a panel would only repeat the description. */}
        <Explain w={w} action={!w.media.path && <HeartButton id={w.id} />} />
        <p>{w.second}</p>
        <small>
          {[
            ...(w.media.path ? [] : [w.type]),
            w.topic,
            ...w.tags,
            ...(w.addedAt ? ["Added " + dayOf(w.addedAt, prefs)] : []),
          ].join(" · ")}
        </small>
        {w.aliases.length > 0 && <p>Also accepted · {w.aliases.join(", ")}</p>}
        <label className="field">
          My example sentence
          <input
            placeholder="Write your own sentence with it…"
            key={n?.example || ""}
            defaultValue={n?.example || ""}
            maxLength={500}
            onBlur={(e) => {
              const example = e.target.value.trim();
              if (example !== (n?.example || ""))
                edit(w.id, { example }).catch(() =>
                  alert("Save failed. Keep a copy and try again."),
                );
            }}
          />
        </label>
        <div className="plan">
          <label className="field">
            Status
            <select
              value={known}
              onChange={(e) => {
                const to = e.target.value as Plan["status"];
                if (
                  to === "Newly discovered" &&
                  !confirm(
                    "Clear this word's review schedule? Its history stays.",
                  )
                )
                  return;
                plan(to, dueAfter(to, Date.now()));
              }}
            >
              {statuses.slice(0, 4).map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Next review
            <input
              type="date"
              key={due}
              defaultValue={due}
              onPointerDown={() => (typing.current = false)}
              onKeyDown={(e) => {
                if (e.key === "Enter") reschedule(e.currentTarget);
                else if (e.key !== "Tab") typing.current = true;
              }}
              onChange={(e) => {
                if (!typing.current) reschedule(e.target);
              }}
              onBlur={(e) => reschedule(e.target)}
            />
          </label>
        </div>
        <Notes w={w} />
        <h3>Recent attempts</h3>
        {recent.length ? (
          recent.map((a) => (
            <p key={a.id}>
              {date(a.at, prefs)} · {a.result}
            </p>
          ))
        ) : (
          <p>No attempts yet.</p>
        )}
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
                  "Remove this word from practice and Notebook? You cannot bring it back in the app. Its history stays archived. Any open round containing it will close.",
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
