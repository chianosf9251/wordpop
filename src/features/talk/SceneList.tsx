import { useState } from "react";
import scenes from "../../content/conversations.json";
import { words, find } from "../../domain/core";
import { parse } from "../../domain/conversation";
import { queue } from "../../domain/exercises";
import { unseen } from "../../domain/plan";
import { useData } from "../../app/context";
import { go } from "../../app/navigation";
import { finished, useFinished } from "./finished";

export type Scene = (typeof scenes)[number];

/** Removed words stay in the script as plain text. */
export const known = (id: string) => words.some((w) => w.id === id);
export const idsIn = (scene: Scene) =>
  scene.turns.flatMap(([, text]) => {
    const id = parse(String(text)).blank?.id;
    return id && known(id) ? [id] : [];
  });
export const scenesIn = (topic: string) =>
  scenes.filter((s) => s.topic === topic);

/** One category's conversations, those still to do first. */
export function SceneList({ topic }: { topic: string }) {
  const [done, D] = useState(false);
  const past = useFinished();
  const all = scenesIn(topic);
  const list = all.filter((s) => past.has(s.id) === done);
  const count = all.filter((s) => past.has(s.id)).length;
  return (
    <div className="talk-list">
      <button onClick={() => go("learn/talk")}>All categories</button>
      <h2>{topic}</h2>
      <div className="row">
        <button aria-pressed={!done} onClick={() => D(false)}>
          To do ({all.length - count})
        </button>
        <button aria-pressed={done} onClick={() => D(true)}>
          Finished ({count})
        </button>
      </div>
      {!list.length && (
        <p>
          {done
            ? "Conversations you practise to the end appear here."
            : "All finished. Practise any again under Finished."}
        </p>
      )}
      <SceneCards list={list} />
    </div>
  );
}

/** Conversations whose title, setting, speaker or category has every word. */
export function search(query: string) {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const past = finished();
  return scenes
    .filter((s) => {
      const text = [s.title, s.setting, s.other, s.topic]
        .join(" ")
        .toLowerCase();
      return terms.every((t) => text.includes(t));
    })
    .sort((a, b) => Number(past.has(a.id)) - Number(past.has(b.id)));
}

export function SceneCards({ list }: { list: Scene[] }) {
  const { cards, recognition } = useData();
  const queued = queue(cards, recognition);
  const past = useFinished();
  return (
    <div className="board">
      {list.map((s) => (
        <button key={s.id} className="scene" onClick={() => go("talk/" + s.id)}>
          <strong>{s.title}</strong>
          <small>
            {s.topic}
            <br />
            {unseen(idsIn(s).map(find), queued).length} new of {idsIn(s).length}{" "}
            words{past.has(s.id) && ", finished"}
          </small>
        </button>
      ))}
    </div>
  );
}
