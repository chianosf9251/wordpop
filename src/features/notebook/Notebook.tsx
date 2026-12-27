import { dueAfter, source, status, statuses } from "../../domain/status";
import { edit, setPlan } from "../../data/db";
import { useState, useEffect, useRef } from "react";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  SlidersHorizontal,
  Search,
  Plus,
  X,
} from "lucide-react";
import {
  words,
  find,
  topics,
  rank,
  type Plan,
  type Word,
} from "../../domain/core";
import { queue } from "../../domain/exercises";
import { NEW_PER_ROUND } from "../../domain/plan";
import { useData } from "../../app/context";
import { base, go } from "../../app/navigation";
import { dayOf } from "../../ui/format";
import { HeartButton } from "../../ui/HeartButton";
import { start } from "../practice/round";
import { types } from "./types";
import { Editor } from "./Editor";
import { BulkImport } from "./BulkImport";
import { Detail } from "./Detail";

export const blank = {
  q: "",
  sort: "State",
  desc: false,
  page: 0,
  facets: {} as Record<string, string[]>,
};
const PER_PAGE = 25;
/** The first, the last and the current page's neighbours; null is a gap. */
function numbers(page: number, count: number) {
  const shown = [...Array(count).keys()].filter(
    (n) => n === 0 || n === count - 1 || Math.abs(n - page) <= 1,
  );
  return shown.flatMap((n, i) => (i && n - shown[i - 1] > 1 ? [null, n] : [n]));
}
/** The list's columns, each of which sorts it. */
const columns = [
  "Word",
  "Type",
  "Situation",
  "State",
  "Added",
  "Next review",
  "Recall",
];

export function Notebook({ id }: { id?: string }) {
  const { notes, cards, recognition, prefs } = useData();
  const [filter, F] = useState<typeof blank>(
      () =>
        JSON.parse(sessionStorage.getItem("notebook-view") || "null") || blank,
    ),
    [subset, S] = useState<string[] | null>(() =>
      JSON.parse(sessionStorage.getItem("subset") || "null"),
    ),
    [chosen, C] = useState<string[]>(() =>
      JSON.parse(sessionStorage.getItem("chosen") || "[]"),
    ),
    [expanded, B] = useState(false),
    [busy, U] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLElement>(null);
  useEffect(() => {
    sessionStorage.setItem("notebook-view", JSON.stringify(filter));
  }, [filter]);
  useEffect(() => {
    sessionStorage.setItem("chosen", JSON.stringify(chosen));
  }, [chosen]);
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
  const { q, sort, desc, facets } = filter;
  const options: Record<string, string[]> = {
    State: [...statuses],
    Category: topics,
    Type: types,
    "Estimated level": ["A2", "B1", "B2", "C1", "C2"],
    Source: ["Everyday", "House of Cards", "Added by me"],
    Added: ["Past 7 days", "Past 30 days"],
  };
  const refine = (next: Partial<typeof blank>) =>
    F({ ...filter, ...next, page: 0 });
  function toggle(k: string, v: string) {
    const old = facets[k] || [];
    refine({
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
  const score = (id: string) => {
    const c = cards.get(id);
    return c?.firstCount ? c.correctCount / c.firstCount : 2;
  };
  const queued = queue(cards, recognition);
  type Row = { w: Word; due?: number };
  const value = ({ w, due }: Row): string | number | undefined => {
    if (sort === "Word") return w.target;
    if (sort === "Type") return w.type;
    if (sort === "Situation") return w.topic;
    if (sort === "Next review") return due;
    if (sort === "Added") return w.addedAt;
    if (sort === "Recall") return score(w.id) > 1 ? undefined : score(w.id);
    return statuses.indexOf(status(cards.get(w.id), recognition.get(w.id)));
  };
  /** A word with nothing in the column stays last in either direction. */
  const order = (a: Row, b: Row) => {
    const x = value(a),
      y = value(b);
    if (x === undefined || y === undefined)
      return Number(x === undefined) - Number(y === undefined);
    const by =
      typeof x === "string" ? x.localeCompare(String(y)) : x - Number(y);
    return desc ? -by : by;
  };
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
        State: [
          status(c, recognition.get(w.id)),
          ...(due! <= Date.now() ? ["Needs review"] : []),
        ],
        Source: [source(w.id)],
        Added: [7, 30]
          .filter((d) => w.addedAt! > Date.now() - d * 86_400_000)
          .map((d) => "Past " + d + " days"),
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
              !vs.length || !fields[k] || vs.some((v) => fields[k].includes(v)),
          ),
      };
    })
    .filter((x) => x.ok)
    .sort(
      (a, b) =>
        a.r - b.r || order(a, b) || a.w.target.localeCompare(b.w.target),
    );
  const ids = matches.map((x) => x.w.id),
    selected = ids.filter((x) => chosen.includes(x)),
    // A round of new words is as short as one started from Learn.
    fresh = ids
      .filter(
        (x) => status(cards.get(x), recognition.get(x)) === "Newly discovered",
      )
      .slice(0, NEW_PER_ROUND),
    learning = ids.filter(
      (x) => status(cards.get(x), recognition.get(x)) === "Learning",
    );
  // A view saved before there were pages has no page number.
  const pages = Math.max(1, Math.ceil(matches.length / PER_PAGE)),
    page = Math.min(filter.page || 0, pages - 1);
  function turn(to: number) {
    F({ ...filter, page: to });
    list.current?.scrollIntoView();
  }
  const favorite = selected.every((x) => notes.get(x)?.saved);
  async function each(change: (id: string) => Promise<unknown>) {
    U(true);
    try {
      for (const x of selected) await change(x);
    } catch {
      alert("Some words were not saved. Try again.");
    } finally {
      U(false);
    }
  }
  /** Practise, then come back to the same place in the list. */
  function practise(list: string[], mode?: "Daily") {
    sessionStorage.setItem("scroll", String(scrollY));
    start(list, mode);
  }
  function mark(to: Plan["status"]) {
    if (
      to === "Newly discovered" &&
      !confirm(
        `Clear the review schedule of ${selected.length} selected? Their history stays.`,
      )
    )
      return;
    each(async (x) => {
      // A word already there keeps its review date.
      if (status(cards.get(x), recognition.get(x)) !== to)
        await setPlan(x, to, dueAfter(to, Date.now()));
    });
  }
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
                refine({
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
          onChange={(e) => refine({ q: e.target.value })}
        />
        {q && (
          <button aria-label="Clear search" onClick={() => refine({ q: "" })}>
            <X />
          </button>
        )}
        <button onClick={() => B(!expanded)}>
          <SlidersHorizontal />
          Filters
        </button>
      </div>
      {expanded && (
        <article className="facets">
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
        {!selected.length && (
          <button
            className="primary"
            disabled={!fresh.length}
            onClick={() => practise(fresh, "Daily")}
          >
            Practice new words · {fresh.length}
          </button>
        )}
        <button
          className="primary"
          disabled={!selected.length && !learning.length}
          onClick={() => practise(selected.length ? selected : learning)}
        >
          {selected.length
            ? `Practice ${selected.length} selected`
            : `Practice learning words · ${learning.length}`}
        </button>
      </div>
      {selected.length > 0 && (
        <div className="row bulk" role="group" aria-label="Selected words">
          <b>{selected.length} selected</b>
          <select
            aria-label="Mark as"
            disabled={busy}
            value=""
            onChange={(e) => mark(e.target.value as Plan["status"])}
          >
            <option value="" disabled>
              Mark as…
            </option>
            {statuses.slice(0, 4).map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <button
            disabled={busy}
            onClick={() => each((x) => edit(x, { saved: !favorite }))}
          >
            {favorite ? "Remove from favorites" : "Add to favorites"}
          </button>
          <button onClick={() => C([])}>Clear selection</button>
        </div>
      )}
      {!ids.length ? (
        <p>No matches. Try clearing your filters.</p>
      ) : (
        <article className="list" ref={list}>
          <div className="columns">
            {columns.map((name) => (
              <button
                key={name}
                aria-pressed={sort === name}
                aria-label={
                  sort === name
                    ? `${name}, ${desc ? "descending" : "ascending"}`
                    : name
                }
                onClick={() =>
                  refine({ sort: name, desc: sort === name && !desc })
                }
              >
                {name}
                {sort === name && (desc ? <ArrowDown /> : <ArrowUp />)}
              </button>
            ))}
          </div>
          {matches
            .slice(page * PER_PAGE, (page + 1) * PER_PAGE)
            .map(({ w, c, due }) => (
              <div className="item" key={w.id}>
                <input
                  aria-label={"Select " + w.target}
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
                  onClick={() => {
                    sessionStorage.setItem("scroll", String(scrollY));
                    // The word page steps through the list as it was here.
                    sessionStorage.setItem("order", JSON.stringify(ids));
                  }}
                >
                  {w.media.path ? (
                    <img alt="" loading="lazy" src={base + w.media.poster} />
                  ) : (
                    <BookOpen />
                  )}
                  <b>{w.target}</b>
                  <span>{w.type}</span>
                  <span>{w.topic}</span>
                  <span>
                    <em
                      className="chip"
                      data-state={statuses.indexOf(
                        status(c, recognition.get(w.id)),
                      )}
                    >
                      {status(c, recognition.get(w.id))}
                    </em>
                  </span>
                  <span>{w.addedAt ? dayOf(w.addedAt, prefs) : "—"}</span>
                  <span>{due ? dayOf(due, prefs) : "—"}</span>
                  <span>
                    {score(w.id) > 1
                      ? "—"
                      : Math.round(score(w.id) * 100) + "%"}
                  </span>
                </a>
                <HeartButton id={w.id} />
              </div>
            ))}
        </article>
      )}
      {pages > 1 && (
        <nav className="row pages" aria-label="Pages">
          <button disabled={!page} onClick={() => turn(page - 1)}>
            Previous
          </button>
          {numbers(page, pages).map((n, i) =>
            n === null ? (
              <span key={"gap" + i}>…</span>
            ) : (
              <button
                key={n}
                aria-label={"Page " + (n + 1)}
                aria-current={n === page ? "page" : undefined}
                className={n === page ? "primary" : undefined}
                onClick={() => turn(n)}
              >
                {n + 1}
              </button>
            ),
          )}
          <button disabled={page === pages - 1} onClick={() => turn(page + 1)}>
            Next
          </button>
        </nav>
      )}
    </>
  );
}
