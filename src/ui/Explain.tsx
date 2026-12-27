import type { ReactNode } from "react";
import { Volume2 } from "lucide-react";
import { type Word } from "../domain/core";
import { useData } from "../app/context";
import { say, synth } from "./speech";
import { example } from "../domain/example";

export function Listen({ text, label }: { text: string; label: string }) {
  const { prefs } = useData();
  return (
    <button
      disabled={!synth}
      onClick={() => say(text, prefs.voice, prefs.rate)}
    >
      <Volume2 />
      {label}
    </button>
  );
}
export function Explain({ w, action }: { w: Word; action?: ReactNode }) {
  const { prefs } = useData();
  return (
    <>
      <div className="title">
        <h2>{w.target}</h2>
        {action}
      </div>
      {(w.ipa || w.cefr) && (
        <p>
          <small>
            {[w.ipa, w.cefr && "Estimated level " + w.cefr]
              .filter(Boolean)
              .join(" · ")}
          </small>
        </p>
      )}
      <p>
        {w.definition}
        {prefs.mandarin && w.zhHint && (
          <span className="zh" lang="zh-Hant-TW">
            {w.zhHint}
          </span>
        )}
      </p>
      <blockquote>{example(w)}</blockquote>
      {w.collocation && (
        <p>
          <b>Often used together</b> · {w.collocation}
        </p>
      )}
      {w.contrast && <p>{w.contrast}</p>}
      <div className="row">
        <Listen text={w.target} label="Listen to word" />
        <Listen text={example(w)} label="Listen to example" />
      </div>
    </>
  );
}
