import { Volume2 } from "lucide-react";
import { type Word } from "../domain/core";
import { useData } from "../app/context";
import { synth } from "./speech";
import { example } from "../domain/example";

export function Listen({ text, label }: { text: string; label: string }) {
  const { prefs } = useData();
  return (
    <button
      disabled={!synth}
      onClick={() => {
        synth.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = "en-US";
        const voices = synth.getVoices();
        u.voice =
          voices.find((v) => v.name === prefs.voice) ||
          voices.find((v) => v.localService && v.lang === "en-US") ||
          null;
        u.rate = prefs.rate;
        synth.speak(u);
      }}
    >
      <Volume2 />
      {label}
    </button>
  );
}
export function Explain({ w }: { w: Word }) {
  return (
    <>
      <h2>{w.target}</h2>
      {(w.ipa || w.cefr) && (
        <p>
          <small>
            {[w.ipa, w.cefr && "Estimated level " + w.cefr]
              .filter(Boolean)
              .join(" · ")}
          </small>
        </p>
      )}
      <p>{w.definition}</p>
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
