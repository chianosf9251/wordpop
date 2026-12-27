import { useEffect, useMemo, useState, type PointerEvent } from "react";
import { Flashlight, FlashlightOff, Volume2, X } from "lucide-react";
import { useData } from "../../app/context";
import { go } from "../../app/navigation";
import { words, type Change, type Word } from "../../domain/core";
import { cloze, lexicon, matcher, segments } from "../../domain/reading";
import { changeWord } from "../../data/words";
import glossary from "../../content/glossary.json";
import { synth } from "../../ui/speech";
import { type Book, loadBook } from "./books";

const meanings: Record<string, string[]> = glossary;
// Catalog entries whose everyday sense would mislead inside a novel.
const skip = new Set([
  "to go",
  "on the side",
  "check",
  "dressing",
  "joint",
  "cut out",
  "hand in",
  "go over",
]);

type Pick = { term: string; text: string; paragraph: string };

export function Reader({ id, chapter }: { id: string; chapter: number }) {
  useData(); // Re-render when a word is saved.
  const [book, B] = useState<Book>(),
    [failed, F] = useState(false),
    [pick, P] = useState<Pick>(),
    [light, L] = useState(localStorage.getItem("flashlight") !== "off");
  useEffect(() => {
    loadBook(id).then(B, () => F(true));
  }, [id]);

  const mine = new Map<string, Word>(
    words
      .filter((w) => !skip.has(w.target.toLowerCase()))
      .map((w) => [w.target.toLowerCase(), w]),
  );
  const terms = [...new Set([...mine.keys(), ...Object.keys(meanings)])];
  const key = terms.join("|");
  const { forms, pattern } = useMemo(() => {
    const forms = lexicon(key.split("|"));
    return { forms, pattern: matcher(forms) };
  }, [key]);

  const at = book
    ? Math.min(Math.max(0, chapter || 0), book.chapters.length - 1)
    : 0;
  const page = useMemo(
    () =>
      book?.chapters[at].paragraphs.map((p) => ({
        text: p,
        // "Cabinet" the government is not a filing cabinet.
        parts: segments(p, forms, pattern).map((s) =>
          typeof s !== "string" && s.term === "cabinet" && s.text[0] === "c"
            ? s.text
            : s,
        ),
      })) || [],
    [book, at, forms, pattern],
  );
  useEffect(() => {
    if (!book) return;
    localStorage.setItem("chapter:" + id, String(at));
    P(undefined);
    scrollTo(0, 0);
  }, [book, id, at]);

  if (failed)
    return (
      <p role="alert">
        This book could not be loaded. Reconnect and reload the page.
      </p>
    );
  if (!book) return <p>Opening the book…</p>;

  const shine = (e: PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--x", e.clientX - box.left + "px");
    e.currentTarget.style.setProperty("--y", e.clientY - box.top + "px");
  };
  const turn = (to: number) => go(`read/${id}/${to}`);
  const found = [
    ...new Set(
      page.flatMap((p) =>
        p.parts.flatMap((s) => (typeof s === "string" ? [] : [s.term])),
      ),
    ),
  ];

  return (
    <div className="reader">
      <header>
        <button onClick={() => go("read")}>All books</button>
        <h1>{book.title}</h1>
        <label>
          Chapter
          <select value={at} onChange={(e) => turn(Number(e.target.value))}>
            {book.chapters.map((c, i) => (
              <option key={c.title} value={i}>
                {c.title}
              </option>
            ))}
          </select>
        </label>
        <button
          aria-pressed={light}
          onClick={() => {
            localStorage.setItem("flashlight", light ? "off" : "on");
            L(!light);
          }}
        >
          {light ? <Flashlight /> : <FlashlightOff />}
          Flashlight
        </button>
      </header>

      <article
        className={light ? "leaf lit" : "leaf"}
        onPointerMove={shine}
        onPointerDown={shine}
        lang="en"
      >
        <h2>{book.chapters[at].title}</h2>
        {page.map((p, i) => (
          <p key={i}>
            {p.parts.map((s, j) => {
              if (typeof s === "string") return s;
              const show = () => P({ ...s, paragraph: p.text });
              return (
                <span
                  key={j}
                  className="word"
                  role="button"
                  tabIndex={0}
                  aria-current={
                    pick?.term === s.term && pick.paragraph === p.text
                  }
                  onPointerEnter={(e) => e.pointerType === "mouse" && show()}
                  onClick={show}
                  onFocus={show}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      show();
                    }
                  }}
                >
                  {s.text}
                </span>
              );
            })}
          </p>
        ))}
        <div className="row">
          {at > 0 && (
            <button className="primary" onClick={() => turn(at - 1)}>
              Previous chapter
            </button>
          )}
          {at < book.chapters.length - 1 && (
            <button className="primary" onClick={() => turn(at + 1)}>
              Next chapter
            </button>
          )}
        </div>
        <p className="note">
          <a href={book.source} target="_blank" rel="noreferrer">
            {book.title} by {book.author}, Project Gutenberg
          </a>
        </p>
      </article>

      <aside
        className={pick ? "meaning open" : "meaning"}
        aria-label="Word meaning"
        aria-live="polite"
      >
        {pick ? (
          <Meaning
            key={pick.term}
            pick={pick}
            word={mine.get(pick.term)}
            close={() => P(undefined)}
          />
        ) : (
          <p>
            {found.length} words in this chapter are underlined. Point at one to
            see its meaning.
          </p>
        )}
      </aside>
    </div>
  );
}

function Meaning({
  pick,
  word,
  close,
}: {
  pick: Pick;
  word?: Word;
  close: () => void;
}) {
  const [error, E] = useState("");
  const [definition, zh] = word
    ? [word.definition, word.zhHint]
    : meanings[pick.term];
  const save = async () => {
    const c: Change = {
      id: crypto.randomUUID(),
      target: pick.term,
      type: "Other",
      topic: "From my reading",
      tags: ["Reading"],
      definition: definition,
      zhHint: zh,
      exampleTemplate: cloze(pick.paragraph, pick.text),
      // The sentence may need the inflected form.
      aliases:
        pick.text.toLowerCase() === pick.term ? [] : [pick.text.toLowerCase()],
      removed: false,
    };
    try {
      await changeWord(c);
    } catch {
      E("Could not save. Try again.");
    }
  };
  return (
    <>
      <div className="between">
        <h2>{word?.target || pick.term}</h2>
        <button className="shut" aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      <p>{definition}</p>
      {zh && <p lang="zh-Hant">{zh}</p>}
      <div className="row">
        {synth && (
          <button
            onClick={() => {
              synth.cancel();
              const u = new SpeechSynthesisUtterance(pick.term);
              u.lang = "en-US";
              synth.speak(u);
            }}
          >
            <Volume2 />
            Listen
          </button>
        )}
        {word ? (
          <button onClick={() => go("notebook/" + word.id)}>
            Open in Notebook
          </button>
        ) : (
          <button className="primary" onClick={save}>
            Save to Notebook
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
