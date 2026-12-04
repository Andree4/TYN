import { memo, useMemo, type RefObject } from "react";
import type {
  TranscriptItem,
  ContentSelection,
} from "../../../shared/workspace";
import { timeLabel, sourceLabel } from "../../workspace";
export interface ReadingParagraph {
  key: string;
  start: number;
  source: string;
  items: TranscriptItem[];
  characters: number;
}
export function groupTranscript(items: TranscriptItem[]): ReadingParagraph[] {
  const groups: ReadingParagraph[] = [];
  for (const item of [...items].sort(
    (a, b) => a.start - b.start || a.end - b.end,
  )) {
    const previous = groups.at(-1);
    const last = previous?.items.at(-1);
    if (
      !previous ||
      previous.source !== item.source ||
      last?.language !== item.language ||
      last?.targetLanguage !== item.targetLanguage ||
      item.start - (last?.end ?? 0) > 9 ||
      previous.characters > 720
    )
      groups.push({
        key: item.id,
        start: item.start,
        source: item.source,
        items: [item],
        characters: item.text.length,
      });
    else {
      previous.items.push(item);
      previous.characters += item.text.length;
    }
  }
  return groups;
}
export const TranscriptPanel = memo(function TranscriptPanel({
  items,
  display,
  targetLanguage,
  scroll,
}: {
  items: TranscriptItem[];
  display: ContentSelection;
  targetLanguage: string;
  scroll: RefObject<HTMLDivElement | null>;
}) {
  const groups = useMemo(() => groupTranscript(items), [items]);
  const targets = new Set(
    items.map((item) => item.targetLanguage).filter(Boolean),
  );
  return (
    <div
      className="reading-document"
      ref={scroll}
      aria-label="Transcripción completa"
    >
      <div
        className={`document-columns-heading ${display === "both" ? "two-columns" : ""}`}
      >
        {display !== "translation" && (
          <div>
            <span>ORIGINAL</span>
            <strong>Lo que se dijo</strong>
          </div>
        )}
        {display !== "original" && (
          <div>
            <span>
              TRADUCCIÓN ·{" "}
              {targets.size > 1
                ? "VARIOS IDIOMAS"
                : (
                    targets.values().next().value ?? targetLanguage
                  ).toUpperCase()}
            </span>
            <strong>En tus palabras</strong>
          </div>
        )}
      </div>
      {!items.length && (
        <div className="document-empty">
          <span className="reading-caret" />
          <h3>Tu texto empieza aquí.</h3>
          <p>
            Cuando inicies la sesión, las palabras se irán uniendo en una
            lectura continua.
          </p>
        </div>
      )}
      {groups.map((group) => (
        <section
          key={group.key}
          className={`reading-paragraph ${display === "both" ? "two-columns" : ""}`}
        >
          {display !== "translation" && (
            <div className="reading-original">
              <div className="paragraph-caption">
                <time>{timeLabel(group.start)}</time>
                {
                  <span className="source-tag">
                    {sourceLabel(group.source)}
                    {" · " +
                      group.items[0].language.toUpperCase() +
                      (group.items[0].targetLanguage
                        ? " → " + group.items[0].targetLanguage!.toUpperCase()
                        : "")}
                    {group.items[0].sourceName
                      ? ` · ${group.items[0].sourceName}`
                      : ""}
                  </span>
                }
              </div>
              <p>
                {group.items.map((item, index) => (
                  <span
                    key={item.id}
                    className={item.final ? "" : "live-words"}
                  >
                    {index > 0 ? " " : ""}
                    {item.text || "Original no guardado"}
                  </span>
                ))}
              </p>
            </div>
          )}
          {display !== "original" && (
            <div className="reading-translation">
              <div className="paragraph-caption">
                <time>{timeLabel(group.start)}</time>
                {
                  <span className="source-tag">
                    {sourceLabel(group.source)}
                  </span>
                }
              </div>
              <p>
                {group.items
                  .filter((i) => i.translation || i.translationPreview)
                  .map((item, index) => (
                    <span
                      key={item.id}
                      className={
                        !item.translation ? "live-translation" : undefined
                      }
                    >
                      {index > 0 ? " " : ""}
                      {item.translation || item.translationPreview}
                    </span>
                  ))}
                {group.items.some((i) => i.translationStatus === "pending") && (
                  <span className="translation-pending">
                    {" "}
                    Traducción en curso…
                  </span>
                )}
                {group.items.some((i) => i.translationStatus === "error") && (
                  <span className="translation-error">
                    {" "}
                    Hay una parte pendiente de reintento.
                  </span>
                )}
                {group.items.every((i) => i.translationStatus === "off") && (
                  <span className="translation-pending">
                    No se guardó traducción para este texto.
                  </span>
                )}
              </p>
            </div>
          )}
        </section>
      ))}
    </div>
  );
});
