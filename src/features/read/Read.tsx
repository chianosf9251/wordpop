import { go } from "../../app/navigation";
import { fabric } from "../../ui/Tape";
import { shelf } from "./books";
import { Reader } from "./Reader";

export const bookmark = (id: string) =>
  Number(localStorage.getItem("chapter:" + id) || 0);

export function Read({ id, chapter }: { id?: string; chapter?: string }) {
  if (id && shelf.some((b) => b.id === id))
    return (
      <Reader
        key={id}
        id={id}
        chapter={chapter === undefined ? bookmark(id) : Number(chapter)}
      />
    );
  return (
    <div className="shelf">
      <h1>Read</h1>
      <p>Shine the light on an underlined word to see what it means.</p>
      {shelf.map((b) => (
        <button
          key={b.id}
          className="cover patch"
          {...fabric(b.topic)}
          onClick={() => go("read/" + b.id)}
        >
          <strong>{b.title}</strong>
          <span>{b.author}</span>
          <span>{b.about}</span>
          <small>
            {b.level}
            {bookmark(b.id) > 0 && ", bookmarked"}
          </small>
        </button>
      ))}
      <p className="note">
        Public-domain books in the United States, from Project Gutenberg.
        Meanings outside your word list are AI-drafted.
      </p>
    </div>
  );
}
