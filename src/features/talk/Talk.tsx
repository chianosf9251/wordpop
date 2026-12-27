import { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import scenes from "../../content/conversations.json";
import { find, type Word } from "../../domain/core";
import {
  answer,
  fits,
  initials,
  parse,
  type Line,
} from "../../domain/conversation";
import { queue } from "../../domain/exercises";
import { unseen } from "../../domain/plan";
import { useData } from "../../app/context";
import { go } from "../../app/navigation";
import { say, synth } from "../../ui/speech";
import { Tape } from "../../ui/Tape";
import { start } from "../practice/round";
import { setFinished, useFinished } from "./finished";
import { idsIn, known, type Scene } from "./SceneList";
import { Learn } from "../learn/Learn";

export function Talk({ id }: { id?: string }) {
  const { cards, recognition } = useData();
  const past = useFinished();
  const scene = scenes.find((s) => s.id === id);
  if (!scene) return <Learn tab="talk" />;
  // The next unfinished one after this, wrapping round to the start.
  const from = scenes.indexOf(scene) + 1;
  const next = [...scenes.slice(from), ...scenes.slice(0, from)].find(
    (s) => s !== scene && !past.has(s.id),
  );
  const fresh = unseen(idsIn(scene).map(find), queue(cards, recognition));
  return (
    <Chat
      key={scene.id}
      scene={scene}
      fresh={fresh.map((w) => w.id)}
      next={next?.id}
    />
  );
}

function Chat({
  scene,
  fresh,
  next,
}: {
  scene: Scene;
  fresh: string[];
  next?: string;
}) {
  const lines = scene.turns.map(([mine, text]) => ({
    mine: !!mine,
    ...parse(String(text)),
  }));
  const open = (line: Line) => !!line.blank && known(line.blank.id);
  /** The first line at or after `from` that waits for the learner. */
  const waiting = (from: number) => {
    const i = lines.findIndex((l, n) => n >= from && open(l));
    return i < 0 ? lines.length : i;
  };
  const [at, A] = useState(() => waiting(0)),
    [alone, S] = useState(0),
    [own, O] = useState<Record<number, string>>({});
  const total = idsIn(scene).length;
  const marked = useFinished().has(scene.id);
  const { prefs } = useData();
  const done = at >= lines.length;
  const sentence = (line: Line, i: number) =>
    line.before +
    (open(line) ? own[i] || answer(line, find(line.blank!.id)) : "") +
    line.after;
  const speak = (i: number, after = false) =>
    say(sentence(lines[i], i), prefs.voice, prefs.rate, after);
  const [sound, U] = useState(localStorage.getItem("sound") !== "off");
  // Play each line once as it appears: yours when answered, then theirs.
  const heard = useRef(0);
  useEffect(() => {
    const from = heard.current;
    heard.current = at;
    if (!sound) return;
    let queued = false;
    for (let i = from; i < Math.min(at, lines.length); i++) {
      // Stage directions in brackets are not spoken.
      if (lines[i].before.startsWith("(")) continue;
      speak(i, queued);
      queued = true;
    }
    // Only a new line should start playback.
  }, [at]);
  useEffect(() => {
    // With every word removed there is nothing to say, so nothing is finished.
    if (done && total) setFinished(scene.id, true);
  }, [done, total, scene.id]);

  return (
    <div className="chat">
      <header>
        <button
          onClick={() => go("learn/talk/" + encodeURIComponent(scene.topic))}
        >
          Back to conversations
        </button>
        <h1>{scene.title}</h1>
        <Tape topic={scene.topic} />
        <p>{scene.setting}</p>
      </header>
      <div className="row controls">
        <button
          role="switch"
          aria-checked={marked}
          className="switch"
          onClick={() => setFinished(scene.id, !marked)}
        >
          Finished
          <span aria-hidden="true" />
        </button>
        {synth && (
          <button
            onClick={() => {
              localStorage.setItem("sound", sound ? "off" : "on");
              if (sound) synth.cancel();
              U(!sound);
            }}
          >
            {sound ? <Volume2 /> : <VolumeX />}
            Sound {sound ? "on" : "off"}
          </button>
        )}
      </div>
      <ol aria-live="polite">
        {lines.slice(0, at + 1).map((line, i) => {
          const word = open(line) ? find(line.blank!.id) : undefined;
          const gone = line.blank && !word ? "…" : "";
          return (
            <li key={i} className={line.mine ? "mine" : ""}>
              <b>{line.mine ? "You" : scene.other}</b>
              {i === at && word ? (
                <Reply
                  line={line}
                  word={word}
                  done={(unaided, kept) => {
                    if (unaided) S(alone + 1);
                    if (kept) O({ ...own, [i]: kept });
                    A(waiting(at + 1));
                  }}
                />
              ) : (
                <p>
                  {line.before}
                  {word ? <mark>{own[i] || answer(line, word)}</mark> : gone}
                  {line.after}
                  {synth && sound && (
                    <button
                      className="icon"
                      aria-label="Listen to this line"
                      onClick={() => speak(i)}
                    >
                      <Volume2 />
                    </button>
                  )}
                </p>
              )}
              {own[i] && word && (
                <small>Also try: “{answer(line, word)}”.</small>
              )}
            </li>
          );
        })}
      </ol>
      {done && (
        <article>
          <h2>Conversation finished</h2>
          <p role="status">
            You said {alone} of {total} without help.
          </p>
          <div className="row">
            {fresh.length > 0 && (
              <button className="primary" onClick={() => start(fresh, "Daily")}>
                Learn the {fresh.length} new words
              </button>
            )}
            <button onClick={() => go(next ? "talk/" + next : "learn/talk")}>
              {next ? "Next conversation" : "All conversations"}
            </button>
          </div>
        </article>
      )}
    </div>
  );
}

function Reply({
  line,
  word,
  done,
}: {
  line: Line;
  word: Word;
  done: (unaided: boolean, kept?: string) => void;
}) {
  const { prefs } = useData();
  const [input, I] = useState(""),
    [help, H] = useState(false),
    [zh, Z] = useState(false),
    [shown, S] = useState(false),
    [miss, M] = useState(false);
  const right = answer(line, word);
  const box = useRef<HTMLFormElement>(null);
  // Keep the whole reply in view, clear of the bar at the bottom of a phone.
  useEffect(() => {
    box.current?.scrollIntoView({ block: "nearest" });
  }, []);
  return (
    <form
      ref={box}
      onSubmit={(e) => {
        e.preventDefault();
        if (fits(input, line, word)) done(!help && !zh && !shown);
        else M(true);
      }}
    >
      <p>
        {line.before}
        <span className="gap">_____</span>
        {line.after}
      </p>
      <small>Meaning: {word.definition}</small>
      {help && !shown && <small className="hint">{initials(right)}</small>}
      {zh && <small lang="zh-Hant">{word.zhHint}</small>}
      {shown && (
        <small>
          Answer: <mark>{right}</mark>. Type it to continue.
        </small>
      )}
      <div className="row">
        <input
          required
          autoFocus
          aria-label="Your line"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          value={input}
          onChange={(e) => {
            I(e.target.value);
            M(false);
          }}
        />
        <button className="primary">Send</button>
      </div>
      {miss && (
        <>
          <small role="status">
            Not in my list. The script says “{right}”.
          </small>
          {/* Only the learner can judge a wording the script did not expect. */}
          <div className="row">
            <button type="button" onClick={() => done(false, input.trim())}>
              Mine means the same
            </button>
          </div>
        </>
      )}
      <div className="row">
        <button type="button" onClick={() => H(true)}>
          Hint
        </button>
        {prefs.mandarin && word.zhHint && (
          <button type="button" onClick={() => Z(true)}>
            中文提示
          </button>
        )}
        <button type="button" onClick={() => S(true)}>
          Show answer
        </button>
      </div>
    </form>
  );
}
