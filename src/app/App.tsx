import { useState, useEffect } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Layers } from "lucide-react";
import { Nav } from "./Nav";
import { Home } from "../features/home/Home";
import { Learn } from "../features/learn/Learn";
import { Read } from "../features/read/Read";
import { Talk } from "../features/talk/Talk";
import { temporary, load } from "../data/db";
import { CloudSync } from "../features/settings/CloudSync";
import { Context } from "./context";
import { synth } from "../ui/speech";
import { Practice } from "../features/practice/Practice";
import { Notebook } from "../features/notebook/Notebook";
import { Progress } from "../features/progress/Progress";
import { exportData } from "../features/settings/export";
import { Preferences } from "../features/settings/Preferences";
import css from "../ui/ui.module.css";

export function App() {
  const data = useLiveQuery(load),
    [hash, H] = useState(location.hash),
    [, tick] = useState(0);
  useEffect(() => {
    const f = (e: HashChangeEvent) => {
      synth?.cancel();
      // Practice offers the way back to wherever it was opened from.
      const from = new URL(e.oldURL).hash;
      if (
        location.hash.startsWith("#/practice") &&
        !from.startsWith("#/practice")
      )
        sessionStorage.setItem("from", from);
      H(location.hash);
      // Leaving the Notebook forgets the place, order and ticks of its list,
      // unless it is only to practise.
      if (!/^#\/(notebook|practice)/.test(location.hash))
        ["scroll", "order", "chosen"].forEach((key) =>
          sessionStorage.removeItem(key),
        );
      scrollTo(0, 0);
    };
    addEventListener("hashchange", f);
    const t = setInterval(() => tick(Date.now()), 30000);
    return () => {
      removeEventListener("hashchange", f);
      clearInterval(t);
    };
  }, []);
  const [, route = "home", id, chapter] = hash.split("/");
  if (!data) return null;
  return (
    <Context.Provider value={data}>
      <div
        className={css.app}
        data-theme={data.prefs.theme}
        data-background={data.prefs.background}
      >
        <div className="bunting" aria-hidden="true">
          {Array.from({ length: 32 }, (_, i) => (
            <span key={i} />
          ))}
        </div>
        <div className="shell">
          <header className="side">
            <a className="brand" href="#/home">
              <Layers aria-hidden="true" />
              Wordpop
            </a>
            <Nav route={route === "talk" ? "learn" : route} />
          </header>
          <main data-route={route}>
            {route === "settings" && (
              <h1 className="detail settings-heading">Settings</h1>
            )}
            <CloudSync expanded={route === "settings"} />
            {temporary && (
              <p role="alert">
                Temporary mode · Browser storage is unavailable. Export before
                closing or refreshing.
              </p>
            )}
            {new Set(
              data.attempts
                .filter(
                  (a) => a.at > data.prefs.exportedAt && a.result !== "Skip",
                )
                .map((a) => a.studyDay),
            ).size >= 7 && (
              <button onClick={exportData}>
                Seven active days · Back up progress
              </button>
            )}
            {route === "notebook" ? (
              <Notebook id={id} />
            ) : route === "progress" ? (
              <Progress />
            ) : route === "settings" ? (
              <Preferences />
            ) : route === "learn" ? (
              <Learn tab={id} topic={chapter} />
            ) : route === "talk" ? (
              <Talk id={id} />
            ) : route === "read" ? (
              <Read id={id} chapter={chapter} />
            ) : route === "practice" ? (
              <Practice />
            ) : (
              <Home />
            )}
          </main>
        </div>
      </div>
    </Context.Provider>
  );
}
