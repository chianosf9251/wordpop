import { toCsv } from "../../domain/csv";
import { importCsv } from "../../data/db";
import { useState, useEffect } from "react";
import { ChevronRight } from "lucide-react";
import {
  type Prefs,
  type Backup,
  backgrounds,
  words,
  snapshot,
} from "../../domain/core";
import { db, replace } from "../../data/db";
import { resetBrowser } from "../../data/cloud";
import { useData } from "../../app/context";
import { base } from "../../app/navigation";
import { synth } from "../../ui/speech";
import { download, exportData } from "./export";
import { forget } from "../talk/finished";
import { changeWord } from "../../data/words";

export function Preferences() {
  const { prefs: p, notes } = useData(),
    [file, L] = useState<Backup | null>(null),
    [message, M] = useState(""),
    [storage, D] = useState("Browser storage"),
    [voices, V] = useState(synth?.getVoices() || []);
  useEffect(() => {
    navigator.storage
      ?.persisted?.()
      .then((x) => D(x ? "Persistent storage" : "Standard browser storage"));
    const f = () => V(synth.getVoices());
    synth?.addEventListener("voiceschanged", f);
    return () => synth?.removeEventListener("voiceschanged", f);
  }, []);
  const [imported, setImported] = useState("");
  function set(v: Partial<Prefs>) {
    db.settings.update("prefs", v);
  }
  function csv() {
    download("wordpop.csv", toCsv(words, notes));
  }
  return (
    <section className="detail">
      <article className="editor">
        <label>
          Daily goal
          <select
            value={p.goal}
            onChange={(e) => set({ goal: +e.target.value })}
          >
            {[5, 10, 15, 20].map((n) => (
              <option key={n} value={n}>
                {n} words
              </option>
            ))}
          </select>
        </label>
        <label>
          Theme
          <select
            value={p.theme}
            onChange={(e) => set({ theme: e.target.value as Prefs["theme"] })}
          >
            {["system", "light", "dark"].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <fieldset className="swatches">
          <legend>Background</legend>
          {backgrounds.map((b) => (
            <button
              key={b}
              data-swatch={b}
              aria-pressed={(p.background || "mist") === b}
              onClick={() => set({ background: b })}
            >
              {b[0].toUpperCase() + b.slice(1)}
            </button>
          ))}
        </fieldset>
        <label>
          Study timezone · future attempts only
          <select
            value={p.timezone}
            onChange={(e) => set({ timezone: e.target.value })}
          >
            {[
              ...new Set([
                p.timezone,
                "UTC",
                ...Intl.supportedValuesOf("timeZone"),
              ]),
            ].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label>
          US English voice
          <select
            disabled={!synth}
            value={p.voice}
            onChange={(e) => set({ voice: e.target.value })}
          >
            <option value="">Automatic</option>
            {voices
              .filter((v) => v.lang === "en-US")
              .map((v) => (
                <option key={v.voiceURI}>{v.name}</option>
              ))}
          </select>
        </label>
        <label>
          Speech rate · {p.rate}×
          <input
            type="range"
            min=".5"
            max="2"
            step=".1"
            value={p.rate}
            onChange={(e) => set({ rate: +e.target.value })}
          />
        </label>
        <div className="row">
          <button
            aria-pressed={p.mandarin}
            onClick={() => set({ mandarin: !p.mandarin })}
          >
            {p.mandarin ? "Optional 中文提示" : "English only"}
          </button>
          <button
            aria-pressed={p.motion}
            onClick={() => set({ motion: !p.motion })}
          >
            Motion {p.motion ? "on" : "off"}
          </button>
        </div>
      </article>
      <article>
        <h2>{storage}</h2>
        <p>
          Progress, edits and notes stay in this browser on this site. Other
          projects sharing this origin can access storage. Avoid sensitive
          notes. Clearing site data erases records. Persistent storage helps
          prevent automatic eviction.
        </p>
        <div className="row">
          <button
            disabled={!navigator.storage?.persist}
            onClick={async () =>
              D(
                (await navigator.storage.persist())
                  ? "Persistent storage"
                  : "Persistence declined",
              )
            }
          >
            Request persistence
          </button>
          <button className="primary" onClick={exportData}>
            Export backup
          </button>
          <button onClick={csv}>Export CSV</button>
        </div>
        <label className="file-button">
          Import a Wordpop CSV
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={async (e) => {
              const input = e.currentTarget,
                f = input.files?.[0];
              if (!f) return;
              try {
                if (f.size > 5_000_000) throw Error("The file is over 5 MB");
                const r = await importCsv(await f.text());
                setImported(
                  `${r.added} added · ${r.updated} updated · ${r.invalid} invalid rows. Your own edits and notes were kept.`,
                );
              } catch (error) {
                setImported(
                  error instanceof Error ? error.message : "Import failed.",
                );
              }
              input.value = "";
            }}
          />
        </label>
        <p role="status">{imported}</p>
        <h3>Restore or reset</h3>
        <p>Export a backup first. Restoring replaces all current records.</p>
        <label className="file-button">
          Restore JSON
          <input
            type="file"
            accept=".json"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              L(null);
              M("");
              if (!f) return;
              try {
                if (f.size > 25000000) throw Error();
                L(snapshot.parse(JSON.parse(await f.text())));
              } catch {
                M(
                  "Invalid or unsupported backup (25 MB maximum). No records changed.",
                );
              }
            }}
          />
        </label>
        {file && (
          <>
            <p>
              {new Date(file.exportedAt).toLocaleString()} ·{" "}
              {file.attempts.length} attempts · {file.notebook.length} notebook
              records · {file.settings[0].changes.length} word changes
            </p>
            <button
              onClick={async () => {
                if (confirm("Replace all records with this backup?")) {
                  try {
                    await replace(file);
                    sessionStorage.removeItem("filters");
                    sessionStorage.removeItem("subset");
                    location.reload();
                  } catch {
                    M("Restore failed. No records changed.");
                  }
                }
              }}
            >
              Restore backup
            </button>
          </>
        )}
        <p role="alert">{message}</p>
        <button
          onClick={async () => {
            if (
              confirm(
                "Delete all progress, notes and custom words from this browser and sign out of cloud sync? Data already synced stays in your account and returns when you sign in again. Export first to keep a copy.",
              )
            ) {
              try {
                await resetBrowser();
                forget();
                sessionStorage.removeItem("filters");
                sessionStorage.removeItem("subset");
                location.href = "#/practice";
                location.reload();
              } catch {
                M("Reset failed. No records changed.");
              }
            }
          }}
        >
          Reset data
        </button>
      </article>
      <article>
        <h3>Removed words</h3>
        {p.changes
          .filter((c) => c.removed)
          .map((c) => (
            <button
              key={c.id}
              onClick={() => changeWord({ ...c, removed: false })}
            >
              Restore {c.target}
            </button>
          ))}
        <a href={base + "credits.html"}>
          Artwork credits <ChevronRight />
        </a>
      </article>
    </section>
  );
}
