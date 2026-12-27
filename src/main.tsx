import { createRoot } from "react-dom/client";
import { diagnostic } from "./domain/core";
import { db, fallback, init, begin } from "./data/db";
import { App } from "./app/App";
import { timed } from "./features/practice/round";
import "./ui/base.css";
import "./ui/shell.css";
import "./ui/quilt.css";
import "./ui/read.css";

async function boot() {
  await init();
  if (!(await db.sessions.count())) {
    await begin(diagnostic, "Daily", true);
    timed.add((await db.sessions.toArray())[0].id);
  }
  // The first visit opens straight into the diagnostic round.
  if (!location.hash && !(await db.settings.get("prefs"))?.diagnosed)
    history.replaceState(null, "", "#/practice");
  createRoot(document.getElementById("root")!).render(<App />);
}
boot()
  .catch(async () => {
    await fallback();
    await boot();
  })
  .catch(
    () =>
      (document.body.textContent =
        "Storage unavailable. Enable IndexedDB to save progress."),
  );

if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker
    .register(import.meta.env.BASE_URL + "sw.js")
    .catch(() => {}); // Offline loading is optional; study works without it.
