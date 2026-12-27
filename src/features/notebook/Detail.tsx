import { useState } from "react";
import { queueCard } from "../../domain/exercises";
import { PenLine, Trash2 } from "lucide-react";
import { type Change, type Word } from "../../domain/core";
import { edit } from "../../data/db";
import { useData } from "../../app/context";
import { go } from "../../app/navigation";
import { date } from "../../ui/format";
import { Media } from "../../ui/Media";
import { Explain } from "../../ui/Explain";
import { Notes } from "../../ui/Notes";
import { start } from "../practice/round";
import { Editor } from "./Editor";
import { changeWord } from "../../data/words";

export function Detail({ w }: { w: Word }) {
  const { notes, attempts, cards, recognition, prefs } = useData(),
    [editing, E] = useState(false),
    [hide, H] = useState(false),
    n = notes.get(w.id),
    card = queueCard(cards.get(w.id), recognition.get(w.id));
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
        <label>
          My example sentence
          <input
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
