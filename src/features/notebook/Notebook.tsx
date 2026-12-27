import { source, status, statuses } from "../../domain/status";
import { useState, useEffect, useRef } from "react";
import { BookOpen, SlidersHorizontal, Search, Plus, X } from "lucide-react";
import { words, find, topics, rank } from "../../domain/core";
import { queue } from "../../domain/exercises";
import { useData } from "../../app/context";
import { base, go } from "../../app/navigation";
import { date } from "../../ui/format";
import { HeartButton } from "../../ui/HeartButton";
import { start } from "../practice/round";
import { types } from "./types";
import { Editor } from "./Editor";
import { BulkImport } from "./BulkImport";
import { Detail } from "./Detail";

export const blank = {
  q: "",
  sort: "A–Z",
  facets: {} as Record<string, string[]>,
};
export function Notebook({ id }: { id?: string }) {
  const { notes, cards, recognition, attempts, prefs } = useData();
  const [filter, F] = useState<typeof blank>(
      () => JSON.parse(sessionStorage.getItem("filters") || "null") || blank,
    ),
    [subset, S] = useState<string[] | null>(() =>
      JSON.parse(sessionStorage.getItem("subset") || "null"),
    ),
    [chosen, C] = useState<string[]>([]),
    [expanded, B] = useState(false),
    [hide, H] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    sessionStorage.setItem("filters", JSON.stringify(filter));
  }, [filter]);
  useEffect(() => {
    if (id) return;
    // Coming back from a word returns to its row, once.
    const y = sessionStorage.getItem("scroll");
    if (y) scrollTo(0, Number(y));
    sessionStorage.removeItem("scroll");
    function key(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        ref.current?.focus();
      }
    }
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [id]);
  if (id === "import")
    return (
      <BulkImport
        close={() => go("notebook")}
        viewCategory={(category) => {
          F({ ...blank, facets: { Category: [category] } });
          S(null);
          C([]);
          sessionStorage.removeItem("subset");
          go("notebook");
        }}
      />
    );
  if (id === "new") return <Editor close={() => go("notebook")} />;
  if (id && words.some((w) => w.id === id))
    return <Detail key={id} w={find(id)} />;
  const { q, sort, facets } = filter;
  const tags = [...new Set(words.flatMap((w) => w.tags))];
  const options: Record<string, string[]> = {
    Category: topics,
    Tags: tags,
    Type: types,
    "Estimated level": ["A2", "B1", "B2", "C1", "C2"],
    Media: ["Photo", "Animation", "Illustration", "Context"],
    Status: statuses,
    Source: ["Everyday", "House of Cards", "Added by me"],
    Added: ["Past 7 days", "Past 30 days"],
  };
  const flags = ["Saved", "Due now", "Has notes", "Missed", "Challenge"];
  function toggle(k: string, v: string) {
    const old = facets[k] || [];
    F({
      ...filter,
      facets: {
        ...facets,
        [k]: old.includes(v) ? old.filter((x) => x !== v) : [...old, v],
      },
    });
  }
  function clear() {
    F(blank);
    S(null);
    sessionStorage.removeItem("subset");
    C([]);
  }
  const missed = (id: string) =>
    attempts.filter((a) => a.wordId === id && a.result === "Miss").length;
  const score = (id: string) => {
    const c = cards.get(id);
    return c?.firstCount ? c.correctCount / c.firstCount : 2;
  };
  const queued = queue(cards, recognition);
  const matches = words
    .map((w) => {
      const c = cards.get(w.id),
        n = notes.get(w.id),
        r = rank(w, q, n?.note),
        due = queued.get(w.id)?.dueAt;
      const fields: Record<string, string[]> = {
        Category: [w.topic],
        Tags: w.tags,
        Type: [w.type],
        "Estimated level": w.cefr ? [w.cefr] : [],
        Media: [w.media.kind],
        Status: [
          status(c, recognition.get(w.id)),
          ...(due! <= Date.now() ? ["Needs review"] : []),
        ],
        Source: [source(w.id)],
        Added: [7, 30]
          .filter((d) => w.addedAt! > Date.now() - d * 86_400_000)
          .map((d) => "Past " + d + " days"),
      };
      const checks: Record<string, boolean> = {
        Saved: !!n?.saved,
        "Due now": due! <= Date.now(),
        "Has notes": !!n?.note,
        Missed: !!missed(w.id),
        Challenge: n?.challenge ?? !!w.zhHint,
      };
      return {
        w,
        c,
        due,
        r,
        ok:
          (!subset || subset.includes(w.id)) &&
          r < 4 &&
          Object.entries(facets).every(
            ([k, vs]) =>
              !vs.length ||
              (fields[k] ? vs.some((v) => fields[k].includes(v)) : checks[k]),
          ),
      };
    })
    .filter((x) => x.ok)
    .sort(
      (a, b) =>
        a.r - b.r ||
        (sort === "Earliest due"
          ? (a.due ?? Infinity) - (b.due ?? Infinity)
          : sort === "Most missed"
            ? missed(b.w.id) - missed(a.w.id)
            : sort === "Recently studied"
              ? (b.c?.lastAt || 0) - (a.c?.lastAt || 0)
              : sort === "Recently added"
                ? (b.w.addedAt || 0) - (a.w.addedAt || 0)
                : sort === "Lowest accuracy"
                  ? score(a.w.id) - score(b.w.id)
                  : 0) ||
        a.w.target.localeCompare(b.w.target),
    );
  const ids = matches.map((x) => x.w.id),
    selected = ids.filter((x) => chosen.includes(x));
  return (
    <>
      <div className="between">
        <h1>Notebook</h1>
        <div className="row">
          <button className="primary" onClick={() => go("notebook/import")}>
            <Plus />
            Bulk import
          </button>
          <button onClick={() => go("notebook/new")}>
            <Plus />
            Add word
          </button>
        </div>
      </div>
      <div className="row collections">
        {["Everyday", "House of Cards", "Top 20", "Useful", "Spelling"].map(
          (x) => (
            <button
              key={x}
              aria-pressed={!!facets.Tags?.includes(x)}
              onClick={() =>
                F({
                  ...filter,
                  facets: {
                    ...facets,
                    Tags: facets.Tags?.includes(x) ? [] : [x],
                  },
                })
              }
            >
              {x}
            </button>
          ),
        )}
      </div>
      <div className="row search">
        <Search />
        <input
          ref={ref}
          type="search"
          aria-label="Search notebook"
          value={q}
          placeholder="Search words, examples, tags or notes…"
          onChange={(e) => F({ ...filter, q: e.target.value })}
        />
        {q && (
          <button
            aria-label="Clear search"
            onClick={() => F({ ...filter, q: "" })}
          >
            <X />
          </button>
        )}
        <button onClick={() => B(!expanded)}>
          <SlidersHorizontal />
          Filters
        </button>
      </div>
      <div className="row">
        {flags.map((x) => (
          <button
            key={x}
            aria-pressed={!!facets[x]?.length}
            onClick={() => toggle(x, x)}
          >
            {x}
          </button>
        ))}
        <button aria-pressed={hide} onClick={() => H(!hide)}>
          Hide English
        </button>
      </div>
      {expanded && (
        <article>
          {Object.entries(options).map(([k, vs]) => (
            <div className="row" key={k}>
              <b>{k}</b>
              {vs.map((v) => (
                <button
                  key={v}
                  aria-pressed={!!facets[k]?.includes(v)}
                  onClick={() => toggle(k, v)}
                >
                  {v}
                </button>
              ))}
            </div>
          ))}
        </article>
      )}
      <div className="row">
        {subset && (
          <button onClick={clear}>
            Round <X />
          </button>
        )}
        {Object.entries(facets).flatMap(([k, vs]) =>
          vs.map((v) => (
            <button key={k + v} onClick={() => toggle(k, v)}>
              {v}
              <X />
            </button>
          )),
        )}
        {(q || subset || Object.values(facets).some((a) => a.length > 0)) && (
          <button onClick={clear}>Clear all</button>
        )}
      </div>
      <div className="between toolbar">
        <b aria-live="polite">{ids.length} words</b>
        <select
          aria-label="Sort"
          value={sort}
          onChange={(e) => F({ ...filter, sort: e.target.value })}
        >
          {[
            "A–Z",
            "Earliest due",
            "Most missed",
            "Recently studied",
            "Lowest accuracy",
            "Recently added",
          ].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <button
          className="primary"
          disabled={!ids.length}
          onClick={() => start(selected.length ? selected : ids)}
        >
          Practice {selected.length || "results"}
        </button>
      </div>
      {!ids.length ? (
        <p>No matches. Try clearing your filters.</p>
      ) : (
        <article className="list">
          <div className="columns">
            <span>Word</span>
            <span>Type</span>
            <span>Situation</span>
            <span>State</span>
            <span>Next review</span>
            <span>Recall</span>
          </div>
          {matches.map(({ w, c, due }) => (
            <div className="item" key={w.id}>
              <input
                aria-label={"Select " + (hide ? w.id : w.target)}
                type="checkbox"
                checked={chosen.includes(w.id)}
                onChange={(e) =>
                  C(
                    e.target.checked
                      ? [...chosen, w.id]
                      : chosen.filter((x) => x !== w.id),
                  )
                }
              />
              <a
                href={"#/notebook/" + w.id}
                onClick={() =>
                  sessionStorage.setItem("scroll", String(scrollY))
                }
              >
                {w.media.path ? (
                  <img alt="" loading="lazy" src={base + w.media.poster} />
                ) : (
                  <BookOpen />
                )}
                <b>{hide ? "Reveal" : w.target}</b>
                <span>{w.type}</span>
                <span>{w.topic}</span>
                <span>{status(c, recognition.get(w.id))}</span>
                <span>{due ? date(due, prefs) : "—"}</span>
                <span>
                  {score(w.id) > 1 ? "—" : Math.round(score(w.id) * 100) + "%"}
                </span>
              </a>
              <HeartButton id={w.id} />
            </div>
          ))}
        </article>
      )}
    </>
  );
}
