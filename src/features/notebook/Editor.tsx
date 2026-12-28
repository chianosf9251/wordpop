import { useState } from "react";
import { X } from "lucide-react";
import { type Change, type Word, topics } from "../../domain/core";
import { go } from "../../app/navigation";
import { types } from "./types";
import { changeWord } from "../../data/words";

export function Editor({ w, close }: { w?: Word; close: () => void }) {
  const [error, E] = useState("");
  return (
    <article className="editor">
      <div className="between">
        <h2>{w ? "Edit word" : "Add a word"}</h2>
        <button aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget),
            field = (k: string) => String(data.get(k) || "").trim(),
            list = (k: string) => [
              ...new Set(
                field(k)
                  .split(",")
                  .map((x) => x.trim())
                  .filter(Boolean),
              ),
            ];
          const c: Change = {
            id: w?.id || crypto.randomUUID(),
            target: field("Word or expression"),
            type: field("Type") as Change["type"],
            topic: field("Category"),
            tags: list("Tags"),
            definition: field("English definition"),
            exampleTemplate: field("Example"),
            zhHint: field("Chinese hint") || null,
            aliases: list("Alternatives"),
            removed: false,
            // Not editable here; it goes if the word itself is respelled.
            ...(w?.ipa &&
              w.target === field("Word or expression") && { ipa: w.ipa }),
          };
          if (
            !c.target ||
            !c.topic ||
            !c.definition ||
            c.exampleTemplate.split("___").length !== 2 ||
            [...c.tags, ...c.aliases].some((x) => x.length > 120)
          ) {
            E(
              "Fill in the required fields. Use exactly one ___ in your example and keep each tag or alternative under 121 characters.",
            );
            return;
          }
          try {
            await changeWord(c);
            sessionStorage.removeItem("notebook-view");
            sessionStorage.removeItem("subset");
            close();
            go("notebook/" + c.id);
          } catch {
            E("Could not save. Try again.");
          }
        }}
      >
        {Object.entries({
          "Word or expression": w?.target,
          Type: w?.type,
          Category: w?.topic || "My words",
          Tags: w?.tags.join(", "),
          "English definition": w?.definition,
          Example: w?.exampleTemplate,
          "Chinese hint": w?.zhHint,
          Alternatives: w?.aliases.join(", "),
        }).map(([k, v]) => (
          <label key={k}>
            {k}
            {["Tags", "Alternatives"].includes(k)
              ? " (comma separated)"
              : k === "Example"
                ? " (use ___ for the answer)"
                : ""}
            {k === "Type" ? (
              <select name={k} defaultValue={v || "Noun"}>
                {types.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            ) : (
              <input
                list={k === "Category" ? "topics" : undefined}
                name={k}
                defaultValue={v || ""}
                required={!["Tags", "Chinese hint", "Alternatives"].includes(k)}
                maxLength={
                  k === "Example"
                    ? 500
                    : k === "Chinese hint"
                      ? 300
                      : ["Category", "Word or expression"].includes(k)
                        ? 120
                        : 1000
                }
              />
            )}
          </label>
        ))}
        <datalist id="topics">
          {topics.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </datalist>
        <p>
          <small>
            Changes stay in this browser. Renaming a word replaces its artwork
            with a text clue and closes any round containing it.
          </small>
        </p>
        {error && <p role="alert">{error}</p>}
        <button className="primary">Save word</button>
      </form>
    </article>
  );
}
