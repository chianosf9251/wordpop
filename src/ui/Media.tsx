import { useState, useEffect, useRef } from "react";
import { BookOpen, Pause, Play } from "lucide-react";
import { type Word } from "../domain/core";
import { useData } from "../app/context";
import { base } from "../app/navigation";
import { HeartButton } from "./HeartButton";

export function Media({
  w,
  hideText = false,
}: {
  w: Word;
  hideText?: boolean;
}) {
  const { prefs } = useData(),
    [paused, set] = useState(
      !prefs.motion || matchMedia("(prefers-reduced-motion: reduce)").matches,
    ),
    [hidden, hide] = useState(false),
    [failed, fail] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const ob = new IntersectionObserver(([e]) => hide(!e.isIntersecting));
    ob.observe(ref.current!);
    return () => ob.disconnect();
  }, []);
  const m = w.media,
    anim = m.kind === "Animation",
    still = anim && (paused || hidden);
  return (
    <div className={"media " + w.type} ref={ref}>
      <div className="tools">
        <span className="badge">
          <span />
          {w.type}
        </span>
        <HeartButton id={w.id} />
      </div>
      {failed || !m.path ? (
        <div className="context">
          <BookOpen aria-hidden="true" />
          {hideText ? "Recall the missing expression" : w.definition}
        </div>
      ) : (
        <>
          <img
            alt={m.description}
            onError={() => fail(true)}
            src={base + (still ? m.poster : m.path)}
          />
          {still && <img src={base + m.after} alt="After" />}
        </>
      )}
      {anim && (
        <button className="motion" onClick={() => set(!paused)}>
          {paused ? <Play /> : <Pause />}
          {paused ? "Play" : "Pause"}
        </button>
      )}
    </div>
  );
}
