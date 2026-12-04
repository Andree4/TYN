import { useEffect, useState } from "react";
import type {
  WorkspaceSnapshot,
  TranscriptItem,
  WorkspaceEvent,
} from "../shared/workspace";
export function workspace() {
  const api = window.tynAPI?.workspace;
  if (!api) throw new Error("Abre TYN desde la aplicación de escritorio");
  return api;
}
export function reduceWorkspace(
  previous: WorkspaceSnapshot,
  event: WorkspaceEvent,
): WorkspaceSnapshot {
  if (
    event.revision !== undefined &&
    previous.revision !== undefined &&
    event.revision <= previous.revision
  )
    return previous;
  const revision = event.revision ?? previous.revision;
  if (event.type === "state")
    return { ...previous, revision, state: event.state };
  if (event.type === "reset") return { ...previous, revision, segments: [] };
  if (event.type === "level")
    return {
      ...previous,
      revision,
      state: {
        ...previous.state,
        level: event.level,
        inputLevels: event.inputLevels ?? previous.state.inputLevels,
      },
    };
  if (event.segment.sessionId !== previous.state.sessionId)
    return { ...previous, revision };
  const segments = [...previous.segments];
  const index = segments.findIndex((s) => s.id === event.segment.id);
  if (index < 0) segments.push(event.segment);
  else segments[index] = event.segment;
  return { ...previous, revision, segments };
}
export function useWorkspace() {
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot>();
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    let initialized = false;
    const buffered: WorkspaceEvent[] = [];
    let off = () => {};
    try {
      const api = workspace();
      off = api.onEvent((event) => {
        if (!alive) return;
        if (!initialized) {
          buffered.push(event);
          return;
        }
        setSnapshot((previous) =>
          previous ? reduceWorkspace(previous, event) : previous,
        );
      });
      void api
        .snapshot()
        .then((initial) => {
          if (!alive) return;
          const current = buffered.reduce(reduceWorkspace, initial);
          initialized = true;
          setSnapshot(current);
        })
        .catch((e) => {
          if (alive) setError(humanError(e));
        });
    } catch (e) {
      setError(humanError(e));
    }
    return () => {
      alive = false;
      off();
    };
  }, []);
  return { snapshot, error };
}
export function humanError(error: unknown) {
  if (String(error).includes("cola de audio llena"))
    return "El audio superó el ritmo de procesamiento. Prueba traducción CPU compacta o cierra programas que usen la GPU; después inicia otra sesión.";
  return (error instanceof Error ? error.message : String(error))
    .replace(/^Error invoking remote method '[^']+': (?:Error: )?/, "")
    .replace(/^Error: /, "");
}
export function original(item: TranscriptItem) {
  return item.text || "Original no guardado";
}
export function translated(item: TranscriptItem) {
  return (
    item.translation ??
    item.translationPreview ??
    (item.translationStatus === "error"
      ? "No se pudo traducir esta parte."
      : item.translationStatus === "pending"
        ? "Traduciendo…"
        : "Traducción no guardada")
  );
}
export function sourceLabel(source: string) {
  return source === "mic" || source === "TÚ"
    ? "TÚ · Mi micrófono"
    : source === "file" || source === "BATCH"
      ? "Archivo"
      : source === "process"
        ? "Aplicación"
        : "Audio del sistema";
}
export function latestSubtitle(items: TranscriptItem[]) {
  return items.reduce<TranscriptItem | undefined>(
    (last, item) =>
      !last || (item.updatedAt ?? item.end) >= (last.updatedAt ?? last.end)
        ? item
        : last,
    undefined,
  );
}
export function timeLabel(seconds: number) {
  const value = Math.max(0, Math.floor(seconds));
  return `${Math.floor(value / 60)
    .toString()
    .padStart(2, "0")}:${(value % 60).toString().padStart(2, "0")}`;
}
