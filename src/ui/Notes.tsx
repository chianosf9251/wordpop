import { useState, useEffect, useRef } from "react";
import { type Word } from "../domain/core";
import { edit } from "../data/db";
import { useData } from "../app/context";

export function Notes({ w }: { w: Word }) {
  const n = useData().notes.get(w.id),
    [draft, set] = useState(n?.note || ""),
    dirty = useRef(false);
  function save() {
    if (dirty.current) {
      dirty.current = false;
      edit(w.id, { note: draft }).catch(() => {
        dirty.current = true;
        alert("Save failed. Keep a copy of your note and try again.");
      });
    }
  }
  const flush = useRef(save);
  flush.current = save;
  useEffect(() => {
    const t = setTimeout(save, 300);
    return () => clearTimeout(t);
  }, [draft]);
  useEffect(() => {
    const f = () => flush.current();
    addEventListener("pagehide", f);
    return () => {
      removeEventListener("pagehide", f);
      f();
    };
  }, []);
  return (
    <label className="field">
      Personal note
      <textarea
        maxLength={4000}
        placeholder="Add a private note…"
        value={draft}
        onBlur={save}
        onChange={(e) => {
          dirty.current = true;
          set(e.target.value);
        }}
      />
    </label>
  );
}
