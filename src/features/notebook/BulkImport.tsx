import { useState } from "react";
import { ArrowRight, X } from "lucide-react";
import { topics } from "../../domain/core";
import { importWords } from "../../data/db";
import { parseVocabulary, type ImportRow } from "../../domain/bulk";

export function BulkImport({
  close,
  viewCategory,
}: {
  close: () => void;
  viewCategory: (category: string) => void;
}) {
  const [category, setCategory] = useState("");
  const [tags, setTags] = useState("");
  const [source, setSource] = useState("");
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [ignored, setIgnored] = useState(0);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [complete, setComplete] = useState(false);
  const [copied, setCopied] = useState(false);
  // Categories matching what is typed; those that start with it come first.
  const typed = category.trim().toLowerCase();
  const starts = (t: string) => Number(t.toLowerCase().startsWith(typed));
  const matches =
    typed && !topics.includes(category) && !complete
      ? topics
          .filter((t) => t.toLowerCase().includes(typed))
          .sort((a, b) => starts(b) - starts(a))
          .slice(0, 6)
      : [];
  // An existing category keeps its spelling, whatever case is typed.
  const name = topics.find((t) => t.toLowerCase() === typed) ?? category.trim();
  const prompt =
    "Turn all vocabulary from this conversation into a single Markdown table for Wordpop. Use exactly these headers: Word | Type | English definition | 中文 | Example. Include one word or expression per row, part of speech (Noun, Verb, Adjective, Adverb, Phrase or Other), a concise English definition, Traditional Chinese translation, and a natural English sentence containing the exact word or expression. Include distinct senses as separate rows. Remove duplicates. Output only the table, with no introduction or additional sections.";
  function inspect() {
    const parsed = parseVocabulary(source);
    setRows(parsed.rows);
    setIgnored(parsed.ignored);
    setPreview(true);
    setMessage("");
  }
  return (
    <article className="bulk-import">
      <div className="between">
        <h2>Bulk import</h2>
        <button onClick={close} aria-label="Close">
          <X />
        </button>
      </div>
      <p>
        Paste a vocabulary list from GPT, including Markdown tables with English
        meanings, Chinese hints or example sentences.
      </p>
      <div className="import-prompt">
        <div>
          <strong>Import from GPT</strong>
          <p>
            Copy this prompt into your vocabulary conversation, then paste GPT's
            table below.
          </p>
        </div>
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(prompt);
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? "Copied!" : "Copy GPT prompt"}
        </button>
        <details>
          <summary>View prompt</summary>
          <textarea
            aria-label="GPT import prompt"
            readOnly
            value={prompt}
            onFocus={(e) => e.currentTarget.select()}
          />
        </details>
      </div>
      <div className="bulk-fields">
        <div>
          <label>
            Category for all words
            <input
              value={category}
              disabled={busy || complete}
              maxLength={120}
              autoComplete="off"
              onChange={(e) => setCategory(e.target.value)}
              placeholder="e.g. House of Cards"
            />
          </label>
          {matches.length > 0 && (
            <div
              className="row matches"
              role="group"
              aria-label="Matching categories"
            >
              {matches.map((topic) => (
                <button key={topic} onClick={() => setCategory(topic)}>
                  {topic}
                </button>
              ))}
            </div>
          )}
        </div>
        <label>
          Shared tags (optional)
          <input
            value={tags}
            disabled={busy || complete}
            onChange={(e) => setTags(e.target.value)}
            placeholder="e.g. TV, Politics"
          />
        </label>
      </div>
      <label>
        Vocabulary list
        <textarea
          value={source}
          disabled={busy}
          onChange={(e) => {
            setSource(e.target.value);
            setPreview(false);
            setComplete(false);
            setMessage("");
          }}
          placeholder={
            "| Word | 中文 | Meaning | Example |\n| --- | --- | --- | --- |\n| resilient | 有韌性的 | able to recover quickly | She is resilient. |\n\nOr: come across — find by chance"
          }
          rows={8}
          maxLength={250000}
        />
      </label>
      <div className="row">
        <button
          className="primary"
          disabled={!source.trim() || busy}
          onClick={() => {
            setComplete(false);
            inspect();
          }}
        >
          Preview import
        </button>
        <small>
          Markdown tables, tab-separated rows, and word — meaning lists
        </small>
      </div>
      {preview && (
        <section className="bulk-preview">
          <div className="between">
            <h3>{rows.length} vocabulary entries</h3>
            <small>{ignored} duplicate or unrecognized lines skipped</small>
          </div>
          {rows.length > 0 ? (
            <div className="bulk-rows">
              {rows.map((row, i) => (
                <div className="bulk-row" key={i}>
                  <div>
                    <strong>{row.target}</strong> <small>{row.type}</small>
                    <div>
                      {row.definition}{" "}
                      {row.zhHint && <small>· {row.zhHint}</small>}
                    </div>
                    <small>{row.exampleTemplate}</small>
                  </div>
                  <button
                    aria-label={"Exclude " + row.target}
                    disabled={busy || complete}
                    onClick={() =>
                      setRows(rows.filter((_, index) => index !== i))
                    }
                  >
                    <X />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p>
              No usable entries found. Include an English definition or an
              example containing the word.
            </p>
          )}
          <p>
            <small>
              Identical words and meanings within the same category are skipped.
              Entries without a usable example use a definition clue. Existing
              progress is retained.
            </small>
          </p>
          <div className="row">
            <button
              className="primary"
              disabled={busy || complete || !category.trim() || !rows.length}
              onClick={async () => {
                setBusy(true);
                setMessage("");
                try {
                  const sharedTags = tags
                    .split(",")
                    .map((tag) => tag.trim())
                    .filter(Boolean);
                  const result = await importWords(
                    rows.map((row) => ({
                      ...row,
                      id: crypto.randomUUID(),
                      topic: name,
                      aliases: [],
                      tags: [...new Set([...sharedTags, ...row.tags])],
                      removed: false,
                    })),
                  );
                  setComplete(true);
                  setMessage(
                    `${result.added} imported · ${result.duplicates} already in this category.`,
                  );
                } catch {
                  setMessage(
                    "Import failed. Check the field lengths and try again.",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? "Importing…" : `Import ${rows.length} words`}
            </button>
            {!category.trim() && rows.length > 0 && (
              <small role="note">
                Fill in “Category for all words” above to import.
              </small>
            )}
            {complete && (
              <button onClick={() => viewCategory(name)}>
                View category <ArrowRight />
              </button>
            )}
          </div>
        </section>
      )}
      {message && <p role="status">{message}</p>}
    </article>
  );
}
