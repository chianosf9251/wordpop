import { useSyncExternalStore } from "react";

// Which conversations this browser has finished, by practice or by hand.
const KEY = "talked";
const listeners = new Set<() => void>();
const read = () => localStorage.getItem(KEY) || "[]";

export function finished() {
  try {
    return new Set<string>(JSON.parse(read()));
  } catch {
    return new Set<string>();
  }
}

export function setFinished(id: string, done: boolean) {
  const all = finished();
  if (done) all.add(id);
  else all.delete(id);
  localStorage.setItem(KEY, JSON.stringify([...all]));
  listeners.forEach((f) => f());
}

/** Re-renders the screen when a conversation is marked. */
export function useFinished() {
  useSyncExternalStore((f) => {
    listeners.add(f);
    return () => listeners.delete(f);
  }, read);
  return finished();
}

export const forget = () => localStorage.removeItem(KEY);
