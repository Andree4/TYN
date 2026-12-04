import { useEffect, useMemo, useState } from "react";
import type { ContentSelection, TranscriptItem } from "../shared/workspace";
import { latestSubtitle } from "./workspace";
export function captionCandidate(
  items: TranscriptItem[],
  display: ContentSelection,
): TranscriptItem | undefined {
  const latest = latestSubtitle(items);
  if (display === "original") return latest;
  return (
    latestSubtitle(
      items.filter(
        (item) => item.translation?.trim() || item.translationPreview?.trim(),
      ),
    ) ?? latest
  );
}
/** Keep a bilingual frame together and readable while the next phrase is pending. */
export function useCaptionFrame(
  items: TranscriptItem[],
  display: ContentSelection,
): TranscriptItem | undefined {
  const candidate = useMemo(
    () => captionCandidate(items, display),
    [items, display],
  );
  const [held, setHeld] = useState<{ item?: TranscriptItem; since: number }>(
    () => ({ item: candidate, since: Date.now() }),
  );
  useEffect(() => {
    if (
      !candidate ||
      !held.item ||
      candidate.sessionId !== held.item.sessionId ||
      display === "original" ||
      candidate.id === held.item.id
    ) {
      setHeld((previous) => ({
        item: candidate,
        since:
          candidate?.id === previous.item?.id &&
          !(
            display !== "original" &&
            (candidate?.translation || candidate?.translationPreview) &&
            !(previous.item?.translation || previous.item?.translationPreview)
          )
            ? previous.since
            : Date.now(),
      }));
      return;
    }
    const remaining = Math.max(0, 1800 - (Date.now() - held.since));
    if (!remaining) {
      setHeld({ item: candidate, since: Date.now() });
      return;
    }
    const timer = setTimeout(
      () => setHeld({ item: candidate, since: Date.now() }),
      remaining,
    );
    return () => clearTimeout(timer);
  }, [candidate, display, held.item?.id, held.since]);
  return candidate && held.item?.sessionId === candidate.sessionId
    ? held.item
    : candidate;
}
