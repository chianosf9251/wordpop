import { useState, useEffect, useRef } from "react";
import {
  Lightbulb,
  Languages,
  SkipForward,
  Check,
  TriangleAlert,
} from "lucide-react";
import { type Session, find, eligible, almost, words } from "../../domain/core";
import { buildExercise, skillFor } from "../../domain/exercises";
import { act, markEasy } from "../../data/db";
import { useData } from "../../app/context";
import { base } from "../../app/navigation";
import { synth } from "../../ui/speech";
import { Media } from "../../ui/Media";
import { Explain } from "../../ui/Explain";
import { Notes } from "../../ui/Notes";
import { Tape } from "../../ui/Tape";
import { timed } from "./round";

export function Question({ s }: { s: Session }) {
  const { attempts, prefs, cards, recognition } = useData(),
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
  const recall = cards.get(w.id),
    skill = event?.skill || skillFor(s, recall, recognition.get(w.id)),
    // The question keeps the form it had when first shown.
    [exercise] = useState(() => buildExercise(w, skill, words, s.id, recall)),
    options = exercise.options,
    hint = !!exercise.definition || s.hints.includes("Definition"),
    action = w.promptKind === "action";
  useEffect(() => {
    if (feedback || !options) return;
    function key(e: KeyboardEvent) {
      // Typing in a drop-down or text box is not an answer.
      if ((e.target as Element).closest?.("input, select, textarea")) return;
      const option = options![Number(e.key) - 1];
      if (option && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey)
        run({ kind: "check", answer: option.id, skip: false, elapsed: null });
    }
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  });
  return (
    <article
      className="quiz"
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.repeat || e.nativeEvent.isComposing))
          e.preventDefault();
      }}
    >
      {/* The picture panel would give a meaning choice away. */}
      {(skill === "recall" || feedback) && <Media w={w} />}
      {!feedback && options ? (
        <div className="choices">
          <Tape topic={w.topic} />
          <h1>{exercise.heading}</h1>
          {options.map((o, i) => (
            <button
              key={o.id}
              disabled={busy}
              onClick={() =>
                run({
                  kind: "check",
                  answer: o.id,
                  skip: false,
                  elapsed: null,
                })
              }
            >
              <kbd>{i + 1}</kbd> {o.text}
            </button>
          ))}
          <div className="row actions">
            <button disabled={busy} onClick={() => check(true)}>
              Skip <SkipForward />
            </button>
          </div>
        </div>
      ) : !feedback ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            check();
          }}
        >
          <Tape topic={w.topic} />
          <div className="between">
            <h1>{exercise.heading}</h1>
            <small>
              {eligible(s.mode, Date.now(), recall) ? null : "Practice only"}
            </small>
          </div>
          {exercise.sentence && <p className="cloze">{exercise.sentence}</p>}
          {action && (
            <small>
              Use the base verb{w.type === "Phrase" ? " + particle" : ""}
            </small>
          )}
          {hint && <p>{w.definition}</p>}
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
              Check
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
                {skill === "recall" && s.feedback && " · " + s.feedback}
              </b>
              <button
                className="primary"
                ref={next}
                disabled={busy}
                onClick={() => run({ kind: "next" })}
              >
                Next
              </button>
            </div>
            {skill === "recall" && event.result === "Target" && (
              <button
                aria-pressed={!!event.easy}
                disabled={!!event.easy}
                onClick={() =>
                  markEasy(event.id).catch(() =>
                    alert("Could not save. Try again."),
                  )
                }
              >
                That was easy
              </button>
            )}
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
