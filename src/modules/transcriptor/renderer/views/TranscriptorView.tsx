import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  AudioLines,
  Captions,
  BookOpen,
  Files,
  History,
  Download,
  Play,
  Square,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Mic,
  MicOff,
  UploadCloud,
  FileAudio,
  ArrowUpRight,
  Check,
  X,
  Search,
  Trash2,
  RefreshCw,
  ChevronRight,
  Loader2,
  CheckCheck,
  SlidersHorizontal,
} from "lucide-react";
import type {
  AudioSources,
  ContentSelection,
  TranscriptItem,
  TranscriptorSettings,
  WorkspaceMode,
  FileJob,
} from "../../shared/workspace";
import { workspace, useWorkspace, humanError } from "../workspace";
import { ModelSettingsPanel } from "../components/workspace/ModelSettingsPanel";
import { LiveControlsPanel } from "../components/workspace/LiveControlsPanel";
import { useCaptionFrame } from "../use-caption-frame";
import { ConfigurationPanel } from "../components/workspace/ConfigurationPanel";
import { PreparationPanel } from "../components/workspace/PreparationPanel";
import { TranscriptPanel } from "../components/workspace/TranscriptPanel";
import { SubtitleBlock } from "../components/workspace/SubtitleBlock";
import { SubtitleStylePanel } from "../components/workspace/SubtitleStylePanel";
import "../workspace.css";

type ViewMode = WorkspaceMode | "preparation" | "models";
const modes: { id: ViewMode; name: string; icon: typeof Captions }[] = [
  { id: "ghost", name: "Subtítulos", icon: Captions },
  { id: "persistent", name: "Lectura en columnas", icon: BookOpen },
  { id: "batch_files", name: "Archivos", icon: Files },
  { id: "history", name: "Historial", icon: History },
];
const descriptions: Record<
  ViewMode,
  { label: string; title: string; description: string }
> = {
  ghost: {
    label: "EN DIRECTO",
    title: "Que nada se te escape.",
    description: "Subtítulos que siguen tu audio. Diseñados por ti.",
  },
  persistent: {
    label: "EN DIRECTO",
    title: "Escucha. Lee. Conserva.",
    description: "Una lectura continua, en el idioma que elijas.",
  },
  batch_files: {
    label: "AUDIO Y VÍDEO",
    title: "Tus archivos, en palabras.",
    description: "Añade un archivo, elige sus idiomas y conviértelo en texto.",
  },
  history: {
    label: "TU BIBLIOTECA",
    title: "Vuelve a tus palabras.",
    description: "Lee, recupera o exporta tus transcripciones guardadas.",
  },
  models: {
    label: "AJUSTES DEL TRANSCRIPTOR",
    title: "Modelos y rendimiento",
    description: "Directo, archivos y consumo del equipo en un solo lugar.",
  },
  preparation: {
    label: "COMPONENTES LOCALES",
    title: "Prepara tu espacio.",
    description: "Todo lo que necesita Transcriptor, sin salir de TYN.",
  },
};
const statusLabels = {
  idle: "Sesión detenida",
  preparing: "Preparando audio y GPU…",
  listening: "Escuchando",
  paused: "Sesión en pausa · sin entradas activas",
  testing: "Probando entradas · 8 segundos",
  stopping: "Terminando la sesión…",
  processing: "Procesando archivos",
  error: "Requiere atención",
};
const jobLabels: Record<FileJob["status"], string> = {
  pending: "En cola",
  decoding: "Preparando audio",
  transcribing: "Transcribiendo",
  translating: "Traduciendo",
  completed: "Completado",
  error: "Requiere atención",
  cancelled: "Cancelado",
};
const outputLabels: Record<ContentSelection, string> = {
  original: "Original",
  translation: "Traducción",
  both: "Ambos",
};

export default function TranscriptorView({
  initialMode,
  onBackToHub,
}: {
  initialMode?: string;
  onBackToHub?: () => void;
}) {
  const { snapshot, error: loadError } = useWorkspace();
  const caption = useCaptionFrame(
    snapshot?.segments ?? [],
    snapshot?.state.settings.display ?? "original",
  );
  const [mode, setMode] = useState<ViewMode>(
    initialMode === "dual_meeting"
      ? "persistent"
      : modes.some((m) => m.id === initialMode)
        ? (initialMode as WorkspaceMode)
        : "persistent",
  );
  const [error, setError] = useState("");
  const [dismissedError, setDismissedError] = useState("");
  const [notice, setNotice] = useState("");
  const [action, setAction] = useState("");
  const [sources, setSources] = useState<AudioSources>({
    devices: [],
    processes: [],
  });
  const [overlay, setOverlay] = useState({ visible: false, locked: true });
  const [follow, setFollow] = useState(true);
  const [format, setFormat] = useState<"txt" | "srt" | "vtt" | "json">("txt");
  const [query, setQuery] = useState("");
  const [historyPage, setHistoryPage] = useState(0);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [historyNext, setHistoryNext] = useState(false);
  const [entries, setEntries] = useState<
    Awaited<ReturnType<ReturnType<typeof workspace>["history"]>>
  >([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [opened, setOpened] = useState<{
    id: string;
    title: string;
    items: TranscriptItem[];
  }>();
  const [readDisplay, setReadDisplay] = useState<ContentSelection>("both");
  const [confirmDelete, setConfirmDelete] = useState<string>();
  const [dragging, setDragging] = useState(false);
  const [exportSelection, setExportSelection] =
    useState<ContentSelection>("both");
  const scroll = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const act = async (fn: () => Promise<unknown>, key = "") => {
    setError("");
    setNotice("");
    if (key) setAction(key);
    try {
      await fn();
    } catch (e) {
      setError(humanError(e));
    } finally {
      if (key) setAction("");
    }
  };
  const refresh = () =>
    act(async () => {
      setSources(await workspace().sources());
    });
  useEffect(() => {
    let alive = true;
    let receivedOverlayEvent = false;
    void refresh();
    void window.tynAPI.overlay
      .state()
      .then((s) => {
        if (alive && !receivedOverlayEvent) setOverlay(s);
      })
      .catch(() => {});
    const off = window.tynAPI.overlay.onStateChanged((s) => {
      receivedOverlayEvent = true;
      if (alive) setOverlay(s);
    });
    return () => {
      alive = false;
      off();
    };
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 7000);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpened(undefined);
        setConfirmDelete(undefined);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    if (mode !== "history") return;
    let alive = true;
    const timer = setTimeout(() => {
      setHistoryLoading(true);
      void workspace()
        .history(query, {
          offset: historyPage * 20,
          limit: 21,
          ...(dateFrom
            ? { from: new Date(dateFrom + "T00:00:00").getTime() }
            : {}),
          ...(dateTo
            ? {
                to: (() => {
                  const date = new Date(dateTo + "T00:00:00");
                  date.setDate(date.getDate() + 1);
                  return date.getTime();
                })(),
              }
            : {}),
        })
        .then((items) => {
          if (alive) {
            setEntries(items.slice(0, 20));
            setHistoryNext(items.length > 20);
            if (!items.length && historyPage > 0) setHistoryPage((p) => p - 1);
          }
        })
        .catch((e) => {
          if (alive) setError(humanError(e));
        })
        .finally(() => {
          if (alive) setHistoryLoading(false);
        });
    }, 180);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [
    mode,
    query,
    historyPage,
    dateFrom,
    dateTo,
    historyVersion,
    snapshot?.state.status,
  ]);
  useEffect(() => {
    if (!opened) return;
    const id = opened.id;
    return workspace().onEvent((event) => {
      if (event.type !== "segment" || event.segment.sessionId !== id) return;
      setOpened((previous) => {
        if (previous?.id !== id) return previous;
        const items = [...previous.items];
        const index = items.findIndex((i) => i.id === event.segment.id);
        if (index < 0) items.push(event.segment);
        else items[index] = event.segment;
        return { ...previous, items };
      });
    });
  }, [opened?.id]);
  useEffect(() => {
    if (
      !opened ||
      !snapshot ||
      !["idle", "error"].includes(snapshot.state.status)
    )
      return;
    let alive = true;
    void workspace()
      .openSession(opened.id)
      .then((items) => {
        if (alive)
          setOpened((previous) =>
            previous?.id === opened.id ? { ...previous, items } : previous,
          );
      })
      .catch((e) => {
        if (alive) setError(humanError(e));
      });
    return () => {
      alive = false;
    };
  }, [opened?.id, snapshot?.state.status]);
  useLayoutEffect(() => {
    if (follow && scroll.current && !opened)
      scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [snapshot?.segments, follow, opened?.id]);
  const navigate = (next: ViewMode) => {
    setMode(next);
    setOpened(undefined);
    setError("");
    setNotice("");
    if (page.current) page.current.scrollTop = 0;
  };
  if (!snapshot)
    return (
      <div className="transcriptor-loading" role="status">
        <AudioLines size={30} />
        <h2>
          {loadError ? "No se pudo abrir Transcriptor" : "Abriendo tu espacio…"}
        </h2>
        <p>{loadError || "Comprobando tus componentes y preferencias."}</p>
        {loadError && (
          <button className="ui-button" onClick={onBackToHub}>
            Volver al workspace
          </button>
        )}
      </div>
    );
  const { state, segments } = snapshot;
  const s = state.settings;
  const busy = !["idle", "error"].includes(state.status);
  const ready =
    state.components.find((c) => c.id === "asr")?.status === "ready";
  const transReady =
    state.components.find(
      (c) =>
        c.id ===
        (s.translationModel === "advanced"
          ? "translation-advanced"
          : s.translationModel === "compact"
            ? "translation-compact"
            : s.translationModel === "light"
              ? "translation-light"
              : "translation"),
    )?.status === "ready";
  const visible = opened?.items ?? segments;
  const finals = visible.filter((i) => i.final);
  const hasTranslation =
    s.translate || visible.some((i) => !!i.targetLanguage || !!i.translation);
  const display = opened ? readDisplay : s.display;
  const pending = visible.filter(
    (i) => i.final && i.translationStatus === "error",
  ).length;
  const translating = visible.filter(
    (i) => i.final && i.translationStatus === "pending",
  ).length;
  const sessionId = opened?.id ?? state.sessionId;
  const canOriginal = finals.length > 0 && finals.every((i) => !!i.text);
  const canTranslated =
    finals.length > 0 && finals.every((i) => !!i.translation);
  const exportContent: ContentSelection = !canOriginal
    ? "translation"
    : !hasTranslation
      ? "original"
      : exportSelection;
  const exportReady =
    finals.length > 0 &&
    (exportContent === "original"
      ? canOriginal
      : exportContent === "translation"
        ? canTranslated
        : canOriginal && canTranslated);
  const change = (patch: Partial<TranscriptorSettings>) =>
    act(() =>
      workspace().settings({
        ...s,
        ...patch,
        ...(patch.display === "original" && !opened
          ? {
              translate: false,
              exportContent: "original",
            }
          : {}),
      }),
    );
  const openResult = async (id: string, title: string) => {
    const items = await workspace().openSession(id);
    setOpened({ id, title, items });
    setReadDisplay(
      items.some((i) => i.text) &&
        items.some((i) => i.translation || i.targetLanguage)
        ? "both"
        : items.some((i) => i.translation)
          ? "translation"
          : "original",
    );
  };
  const retry = () =>
    act(async () => {
      const result = await workspace().retryTranslations(sessionId);
      if (opened) {
        const items = await workspace().openSession(opened.id);
        setOpened((previous) => (previous ? { ...previous, items } : previous));
      }
      setNotice(
        result?.message ?? "Se revisaron las traducciones de esta sesión.",
      );
    }, "retry");
  const addFiles = (paths: string[]) =>
    act(async () => {
      if (!paths.length) return;
      await workspace().addFiles(paths);
      setNotice(
        `${paths.length === 1 ? "Archivo añadido" : "Archivos añadidos"}. Pulsa «Transcribir archivos» para empezar.`,
      );
    }, "add");
  const renderDisplay = () =>
    hasTranslation && (
      <div className="segmented-control" aria-label="Contenido de lectura">
        {(["original", "translation", "both"] as ContentSelection[]).map(
          (value) => (
            <button
              key={value}
              aria-pressed={display === value}
              className={display === value ? "selected" : ""}
              onClick={() =>
                opened ? setReadDisplay(value) : void change({ display: value })
              }
            >
              {outputLabels[value]}
            </button>
          ),
        )}
      </div>
    );
  const renderExport = () =>
    sessionId &&
    finals.length > 0 && (
      <div className="export-toolbar">
        <div className="export-meta">
          <CheckCheck size={15} />
          <span>
            {finals.length} {finals.length === 1 ? "frase" : "frases"}
            {translating ? ` · ${translating} por traducir` : ""}
          </span>
        </div>
        <div className="export-actions">
          {hasTranslation && (
            <select
              aria-label="Contenido exportado"
              value={exportContent}
              onChange={(e) =>
                setExportSelection(e.target.value as ContentSelection)
              }
            >
              <option value="original" disabled={!canOriginal}>
                Solo original
              </option>
              <option value="translation">Solo traducción</option>
              <option value="both" disabled={!canOriginal}>
                Ambos idiomas
              </option>
            </select>
          )}
          <select
            aria-label="Formato de exportación"
            value={format}
            onChange={(e) => setFormat(e.target.value as typeof format)}
          >
            {["txt", "srt", "vtt", "json"].map((f) => (
              <option key={f} value={f}>
                {f.toUpperCase()}
              </option>
            ))}
          </select>
          <button
            className="ui-button"
            disabled={!exportReady || action === "export"}
            title={
              !exportReady
                ? "Espera a que termine la traducción o elige solo original"
                : undefined
            }
            onClick={() =>
              void act(async () => {
                const path = await workspace().export({
                  sessionId,
                  format,
                  content: exportContent,
                });
                if (path) setNotice(`Archivo guardado en ${path}`);
              }, "export")
            }
          >
            <Download size={14} />
            Exportar
          </button>
        </div>
      </div>
    );
  const renderReading = () => (
    <article className="panel reading-panel">
      <div className="reading-toolbar">
        <div>
          <span className="eyebrow">
            {opened ? "LECTURA GUARDADA" : "TEXTO EN DIRECTO"}
          </span>
          <h2>{opened?.title ?? "Tu transcripción"}</h2>
        </div>
        <div className="reading-actions">
          {!opened && (
            <button
              className="ui-button"
              disabled={busy || !segments.length}
              title={
                busy
                  ? "Detén la sesión para limpiar"
                  : "Vaciar la transcripción visible; conserva historial y resultados de archivos"
              }
              onClick={() => void act(() => workspace().clear(), "clear")}
            >
              <Trash2 size={14} />
              Limpiar transcripción
            </button>
          )}
          {!opened && (
            <button
              className="ui-button"
              onClick={() =>
                void act(() => window.tynAPI.overlay.open("columns"))
              }
            >
              <Eye size={15} />
              Overlay en columnas
            </button>
          )}
          {!opened && overlay.visible && (
            <>
              <button
                className="ui-button"
                onClick={() =>
                  void act(() => window.tynAPI.overlay.toggleLock())
                }
              >
                {overlay.locked ? "Desbloquear overlay" : "Bloquear overlay"}
              </button>
              <button
                className="ui-button"
                onClick={() => void act(() => window.tynAPI.overlay.close())}
              >
                Ocultar overlay
              </button>
            </>
          )}
          {renderDisplay()}
          {opened ? (
            <button
              className="icon-button"
              aria-label="Cerrar lectura"
              title="Cerrar lectura (Esc)"
              onClick={() => setOpened(undefined)}
            >
              <X size={16} />
            </button>
          ) : (
            <label className="follow-toggle">
              <input
                type="checkbox"
                checked={follow}
                onChange={(e) => setFollow(e.target.checked)}
              />
              Seguir texto
            </label>
          )}
        </div>
      </div>
      <TranscriptPanel
        items={visible}
        display={display}
        targetLanguage={visible[0]?.targetLanguage ?? s.targetLanguage}
        scroll={scroll}
      />
      {pending > 0 && (
        <div className="reading-attention">
          <span>
            {pending} {pending === 1 ? "parte necesita" : "partes necesitan"}{" "}
            reintento de traducción.
          </span>
          <button
            className="ui-button"
            disabled={busy || action === "retry"}
            onClick={() => void retry()}
          >
            <RefreshCw size={13} />
            {action === "retry" ? "Reintentando…" : "Reintentar traducciones"}
          </button>
        </div>
      )}
      {renderExport()}
    </article>
  );
  const title = descriptions[mode];
  const liveMode = mode === "ghost" || mode === "persistent";
  const liveOperation =
    busy &&
    (state.mode === "ghost" || state.mode === "persistent") &&
    state.status !== "testing";
  const micIncluded = s.source === "mic" ? s.microphoneEnabled !== false : s.includeMicrophone;
  return (
    <div
      className="transcriptor-workspace"
      data-testid="transcriptor-screen"
      ref={page}
    >
      <aside className="transcriptor-rail">
        <button className="rail-back" onClick={onBackToHub}>
          <ArrowLeft size={15} />
          Workspace
        </button>
        <div className="transcriptor-identity">
          <span className="tool-icon">
            <AudioLines size={22} />
          </span>
          <strong>Transcriptor</strong>
          <small>Audio a palabras.</small>
        </div>
        <nav>
          {modes.map(({ id, name, icon: Icon }) => (
            <button
              key={id}
              className={`module-nav ${mode === id ? "selected" : ""}`}
              disabled={
                busy &&
                id !== mode &&
                !(liveMode && (id === "ghost" || id === "persistent"))
              }
              title={
                busy && !(liveMode && (id === "ghost" || id === "persistent"))
                  ? "Detén la sesión para cambiar de modo"
                  : undefined
              }
              onClick={() => navigate(id)}
            >
              <Icon size={17} />
              <span>{name}</span>
            </button>
          ))}
        </nav>
        <div className="rail-bottom">
          <button
            className={`module-nav ${mode === "models" ? "selected" : ""}`}
            onClick={() => navigate("models")}
          >
            <SlidersHorizontal size={17} />
            <span>Modelos y rendimiento</span>
          </button>
          <button
            className={`module-nav ${mode === "preparation" ? "selected" : ""}`}
            onClick={() => navigate("preparation")}
          >
            <Download size={17} />
            <span>Preparación</span>
            {ready && <Check size={13} className="accent-icon" />}
          </button>
          <div className="local-footnote">
            <span className={busy ? "status-dot active" : "status-dot"} />
            {busy ? "Sesión en curso" : "Todo ocurre en tu equipo"}
          </div>
        </div>
      </aside>
      <main className="transcriptor-content">
        <header className="module-page-heading">
          <div>
            <span className="eyebrow">{title.label}</span>
            <h1>{title.title}</h1>
            <p>{title.description}</p>
          </div>
          {mode !== "preparation" && (
            <button
              className="component-indicator"
              onClick={() => navigate("preparation")}
            >
              <span className={ready ? "status-dot active" : "status-dot"} />
              {ready ? "Componentes listos" : "Preparar componentes"}
              <ChevronRight size={14} />
            </button>
          )}
        </header>
        {(error || (state.error && state.error !== dismissedError)) && (
          <div className="feedback error" role="alert">
            <div>
              <strong>Revisa esta acción</strong>
              <span>{error || humanError(state.error)}</span>
            </div>
            <button
              aria-label="Cerrar aviso"
              onClick={() => {
                setError("");
                setDismissedError(state.error ?? "");
              }}
            >
              <X size={15} />
            </button>
          </div>
        )}
        {notice && (
          <div className="feedback success" role="status">
            <Check size={17} />
            <span>{notice}</span>
            <button aria-label="Cerrar aviso" onClick={() => setNotice("")}>
              <X size={15} />
            </button>
          </div>
        )}
        {(liveMode || liveOperation) && state.status !== "testing" && (
          <LiveControlsPanel
            state={state}
            active={liveOperation}
            onChange={change}
            onAction={(fn) => void act(fn)}
          />
        )}
        {busy && !liveMode && (
          <div className="running-notice">
            <AudioLines size={16} />
            <span>
              {statusLabels[state.status]}. Cambiar de sección no detiene la
              sesión.
            </span>
            {state.mode !== "batch_files" && (
              <button
                className="ui-button"
                onClick={() => void act(() => workspace().stop())}
              >
                <Square size={12} />
                Detener
              </button>
            )}
          </div>
        )}
        {mode === "models" ? (
          <ModelSettingsPanel
            state={state}
            busy={busy}
            onChange={change}
            onDownloads={() => navigate("preparation")}
          />
        ) : mode === "preparation" ? (
          <PreparationPanel state={state} busy={busy} act={act} />
        ) : (
          <div
            className={`workspace-columns ${mode === "history" ? "full-width" : ""}`}
          >
            <div className="workspace-primary">
              {liveMode && (
                <section className="session-control panel">
                  <div className="session-state">
                    <span
                      className={
                        state.status === "listening"
                          ? "status-dot active"
                          : "status-dot"
                      }
                    />
                    <div>
                      <strong role="status">
                        {statusLabels[state.status]}
                      </strong>
                      <small>
                        {busy
                          ? (state.inputs?.map((i) => i.name).join(" + ") ??
                            "Conectando la entrada seleccionada")
                          : s.source === "mic"
                            ? "Solo tu micrófono"
                            : s.source === "process"
                              ? "Audio de la aplicación seleccionada"
                              : "Audio de la salida del sistema"}
                      </small>
                    </div>
                  </div>
                  <div className="session-actions">
                    <span className="microphone-indicator">
                      {micIncluded ? <Mic size={14} /> : <MicOff size={14} />}
                      <span>
                        {micIncluded ? "Micro incluido" : "Micro apagado"}
                      </span>
                    </span>
                    {busy ? (
                      <button
                        className="ui-button"
                        disabled={
                          state.status === "stopping" || action === "stop"
                        }
                        onClick={() =>
                          void act(() => workspace().stop(), "stop")
                        }
                      >
                        <Square size={13} />
                        Detener sesión
                      </button>
                    ) : (
                      <button
                        className="ui-button primary"
                        disabled={!ready || !!action}
                        onClick={() => {
                          setOpened(undefined);
                          void act(
                            () => workspace().start(mode as WorkspaceMode),
                            "start",
                          );
                        }}
                      >
                        <Play size={14} />
                        {mode === "ghost"
                          ? "Iniciar subtítulos"
                          : "Iniciar registro"}
                      </button>
                    )}
                  </div>
                  {["listening", "testing"].includes(state.status) && (
                    <div className="input-meters">
                      {(state.inputs ?? []).map((input) => (
                        <label key={input.source}>
                          <span>
                            {input.source === "mic" ? "TÚ · " : "Salida · "}
                            {input.name}
                          </span>
                          <progress
                            aria-label={
                              input.source === "mic"
                                ? "Nivel del micrófono"
                                : "Nivel de salida"
                            }
                            className="audio-level"
                            max={1}
                            value={state.inputLevels?.[input.source] ?? 0}
                          />
                        </label>
                      ))}
                    </div>
                  )}
                </section>
              )}
              {!ready && mode !== "history" && (
                <div className="setup-callout">
                  <Download size={20} />
                  <div>
                    <strong>Un pequeño paso antes de empezar</strong>
                    <p>
                      Prepara el reconocimiento una vez. Después podrás usarlo
                      sin conexión.
                    </p>
                  </div>
                  <button
                    className="ui-button"
                    onClick={() => navigate("preparation")}
                  >
                    Preparar
                  </button>
                </div>
              )}
              {s.translate && !transReady && ready && mode !== "history" && (
                <div className="setup-callout">
                  <Download size={20} />
                  <div>
                    <strong>Falta el componente de traducción</strong>
                    <p>
                      Una sola descarga prepara español e inglés en ambos
                      sentidos.
                    </p>
                  </div>
                  <button
                    className="ui-button"
                    onClick={() => navigate("preparation")}
                  >
                    Descargar
                  </button>
                </div>
              )}
              {mode === "ghost" && (
                <>
                  <section className="panel preview-panel">
                    <div className="panel-heading">
                      <div>
                        <span className="eyebrow">
                          ASÍ SE VERÁ EN TU PANTALLA
                        </span>
                        <h2>Vista previa</h2>
                      </div>
                      <span className="subtle-tag">
                        {s.display === "both"
                          ? "Ambos idiomas"
                          : outputLabels[s.display]}
                      </span>
                    </div>
                    <div className="subtitle-stage">
                      <div className="preview-scene">
                        <span>Tu contenido, sin interrupciones.</span>
                        <i />
                        <i />
                        <i />
                      </div>
                      <div className="preview-subtitle">
                        <SubtitleBlock settings={s} item={caption} preview />
                      </div>
                    </div>
                    <div className="overlay-controls">
                      <button
                        className="ui-button"
                        disabled={busy || !segments.length}
                        title={
                          busy
                            ? "Detén la sesión para limpiar"
                            : "Vaciar la transcripción visible; conserva historial y resultados de archivos"
                        }
                        onClick={() =>
                          void act(() => workspace().clear(), "clear")
                        }
                      >
                        <Trash2 size={14} />
                        Limpiar transcripción
                      </button>
                      <button
                        className="ui-button"
                        onClick={() =>
                          void act(() =>
                            overlay.visible
                              ? window.tynAPI.overlay.close()
                              : window.tynAPI.overlay.open(),
                          )
                        }
                      >
                        {overlay.visible ? (
                          <EyeOff size={15} />
                        ) : (
                          <Eye size={15} />
                        )}{" "}
                        {overlay.visible
                          ? "Ocultar overlay"
                          : "Mostrar overlay"}
                      </button>
                      {overlay.visible && (
                        <button
                          className="ui-button quiet"
                          onClick={() =>
                            void act(() => window.tynAPI.overlay.toggleLock())
                          }
                        >
                          {overlay.locked ? (
                            <Unlock size={14} />
                          ) : (
                            <Lock size={14} />
                          )}{" "}
                          {overlay.locked
                            ? "Desbloquear para mover"
                            : "Bloquear posición"}
                        </button>
                      )}
                      <small>
                        Alt + Shift + O para bloquear o desbloquear.
                      </small>
                    </div>
                  </section>
                  <SubtitleStylePanel settings={s} onChange={change} />
                  {segments.length > 0 && renderExport()}
                </>
              )}
              {mode === "persistent" && (
                <>
                  {renderReading()}
                  <SubtitleStylePanel settings={s} onChange={change} />
                </>
              )}
              {mode === "batch_files" && (
                <>
                  <section className="panel files-panel">
                    <div className="panel-heading">
                      <div>
                        <span className="eyebrow">TU COLA DE TRABAJO</span>
                        <h2>
                          {state.jobs.length
                            ? `${state.jobs.length} ${state.jobs.length === 1 ? "archivo" : "archivos"}`
                            : "Todo empieza con un audio"}
                        </h2>
                      </div>
                      <button
                        className="ui-button primary"
                        disabled={
                          busy ||
                          !state.jobs.some((j) => j.status === "pending") ||
                          !ready ||
                          (s.translate && !transReady)
                        }
                        onClick={() =>
                          void act(() => workspace().runFiles(), "files")
                        }
                      >
                        <Play size={13} />
                        Transcribir archivos
                      </button>
                    </div>
                    <div
                      className={`file-drop ${dragging ? "dragging" : ""} ${state.jobs.length ? "compact" : ""}`}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragging(true);
                      }}
                      onDragLeave={() => setDragging(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragging(false);
                        void addFiles(
                          workspace().filePaths(
                            Array.from(e.dataTransfer.files),
                          ),
                        );
                      }}
                    >
                      <span className="drop-icon">
                        <UploadCloud size={26} />
                      </span>
                      <div>
                        <strong>Arrastra tu audio o vídeo</strong>
                        <p>MP3, WAV, OGG, M4A, MP4 y más.</p>
                      </div>
                      <button
                        className="ui-button"
                        disabled={action === "add"}
                        onClick={() =>
                          void act(async () => {
                            await addFiles(await workspace().selectFiles());
                          })
                        }
                      >
                        Seleccionar archivos
                      </button>
                    </div>
                    {state.jobs.some((j) => j.status === "pending") &&
                      !busy && (
                        <p className="queue-hint">
                          Los archivos están listos en la cola. Pulsa{" "}
                          <strong>Transcribir archivos</strong> para empezar con
                          la configuración elegida.
                        </p>
                      )}
                    <div className="file-list">
                      {state.jobs.map((j) => (
                        <article key={j.id} className="file-row">
                          <span className="file-type">
                            <FileAudio size={21} />
                          </span>
                          <div className="file-info">
                            <strong title={j.path}>{j.name}</strong>
                            {j.detectedLanguage && (
                              <small>
                                Idioma detectado:{" "}
                                {j.detectedLanguage === "en"
                                  ? "English"
                                  : j.detectedLanguage === "es"
                                    ? "Español"
                                    : j.detectedLanguage}
                              </small>
                            )}
                            <div>
                              <span className={`job-status ${j.status}`}>
                                {[
                                  "decoding",
                                  "transcribing",
                                  "translating",
                                ].includes(j.status) && (
                                  <Loader2 size={12} className="spinning" />
                                )}
                                {j.status === "completed" && (
                                  <Check size={12} />
                                )}{" "}
                                {jobLabels[j.status]}
                              </span>
                              {j.segments > 0 && (
                                <small>{j.segments} frases</small>
                              )}
                            </div>
                            {[
                              "decoding",
                              "transcribing",
                              "translating",
                            ].includes(j.status) && (
                              <progress
                                aria-label={`Progreso de ${j.name}`}
                                max={100}
                                value={
                                  j.status === "decoding"
                                    ? undefined
                                    : j.progress
                                }
                              />
                            )}{" "}
                            {j.error && (
                              <p className="file-error">
                                {humanError(j.error)}
                              </p>
                            )}
                            {j.notice && <p>{j.notice}</p>}
                          </div>
                          <div className="file-actions">
                            {j.sessionId && (
                              <button
                                className="ui-button"
                                onClick={() =>
                                  void act(() =>
                                    opened?.id === j.sessionId
                                      ? Promise.resolve(setOpened(undefined))
                                      : openResult(j.sessionId!, j.name),
                                  )
                                }
                              >
                                {opened?.id === j.sessionId
                                  ? "Cerrar resultado"
                                  : "Abrir resultado"}
                                <ArrowUpRight size={13} />
                              </button>
                            )}
                            {["error", "cancelled"].includes(j.status) && (
                              <button
                                className="icon-button"
                                aria-label={`Reintentar ${j.name}`}
                                onClick={() =>
                                  void act(() => workspace().retryJob(j.id))
                                }
                              >
                                <RefreshCw size={14} />
                              </button>
                            )}
                            {[
                              "pending",
                              "decoding",
                              "transcribing",
                              "translating",
                            ].includes(j.status) ? (
                              <button
                                className="icon-button"
                                aria-label={`Cancelar ${j.name}`}
                                onClick={() =>
                                  void act(() => workspace().cancelJob(j.id))
                                }
                              >
                                <X size={15} />
                              </button>
                            ) : (
                              <button
                                className="icon-button"
                                aria-label={`Quitar ${j.name}`}
                                onClick={() =>
                                  void act(async () => {
                                    await workspace().removeJob(j.id);
                                    if (opened?.id === j.sessionId)
                                      setOpened(undefined);
                                  })
                                }
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                    {!state.jobs.length && (
                      <p className="file-privacy">
                        Tus archivos se procesan aquí. El audio no se sube a
                        ningún servidor.
                      </p>
                    )}
                  </section>
                  {opened && renderReading()}
                </>
              )}
              {mode === "history" && (
                <div
                  className={`history-layout ${opened ? "with-reading" : ""}`}
                >
                  <section className="panel history-list-panel">
                    <div className="panel-heading">
                      <div>
                        <span className="eyebrow">GUARDADO EN TU EQUIPO</span>
                        <h2>Tu historial</h2>
                      </div>
                      <span className="count-label">{entries.length}</span>
                    </div>
                    <div className="history-search">
                      <Search size={16} />
                      <input
                        aria-label="Buscar en historial"
                        placeholder="Buscar título o texto…"
                        value={query}
                        onChange={(e) => {
                          setQuery(e.target.value);
                          setHistoryPage(0);
                        }}
                      />
                    </div>
                    <div className="history-date-filters">
                      <label>
                        Desde
                        <input
                          type="date"
                          aria-label="Historial desde"
                          value={dateFrom}
                          max={dateTo || undefined}
                          onChange={(e) => {
                            setDateFrom(e.target.value);
                            setHistoryPage(0);
                          }}
                        />
                      </label>
                      <label>
                        Hasta
                        <input
                          type="date"
                          aria-label="Historial hasta"
                          value={dateTo}
                          min={dateFrom || undefined}
                          onChange={(e) => {
                            setDateTo(e.target.value);
                            setHistoryPage(0);
                          }}
                        />
                      </label>
                      {(dateFrom || dateTo) && (
                        <button
                          className="text-button"
                          onClick={() => {
                            setDateFrom("");
                            setDateTo("");
                            setHistoryPage(0);
                          }}
                        >
                          Todas las fechas
                        </button>
                      )}
                    </div>
                    <div className="history-list">
                      {historyLoading && (
                        <p className="field-hint">Buscando…</p>
                      )}
                      {!historyLoading && !entries.length && (
                        <div className="empty-state">
                          <History size={27} />
                          <h3>
                            {query
                              ? "Sin coincidencias"
                              : "Aún no hay lecturas guardadas"}
                          </h3>
                          <p>
                            {query
                              ? "Prueba con otra palabra."
                              : "Elige guardar en historial al iniciar una sesión. Tus textos aparecerán aquí."}
                          </p>
                        </div>
                      )}
                      {entries.map((entry, index) => (
                        <article
                          key={entry.id}
                          className={`history-entry ${opened?.id === entry.id ? "selected" : ""}`}
                        >
                          {(index === 0 ||
                            new Date(
                              entries[index - 1].createdAt,
                            ).toDateString() !==
                              new Date(entry.createdAt).toDateString()) && (
                            <div className="history-day">
                              {new Date(entry.createdAt).toLocaleDateString(
                                "es",
                                {
                                  weekday: "long",
                                  day: "numeric",
                                  month: "long",
                                  year: "numeric",
                                },
                              )}
                            </div>
                          )}
                          <button
                            className="history-open"
                            aria-label={`Leer ${entry.title}`}
                            onClick={() =>
                              void act(() =>
                                opened?.id === entry.id
                                  ? Promise.resolve(setOpened(undefined))
                                  : openResult(entry.id, entry.title),
                              )
                            }
                          >
                            <span className="history-entry-icon">
                              <BookOpen size={17} />
                            </span>
                            <span>
                              <strong>{entry.title}</strong>
                              <small>
                                {new Date(entry.createdAt).toLocaleDateString(
                                  "es",
                                  { day: "numeric", month: "short" },
                                )}{" "}
                                ·{" "}
                                {Math.max(
                                  1,
                                  Math.round(entry.durationSeconds / 60),
                                )}{" "}
                                min
                              </small>
                            </span>
                            <ChevronRight size={15} />
                          </button>
                          <button
                            className="icon-button history-delete"
                            aria-label={`Eliminar ${entry.title}`}
                            onClick={() => setConfirmDelete(entry.id)}
                          >
                            <Trash2 size={13} />
                          </button>
                          {confirmDelete === entry.id && (
                            <div className="confirmation-inline">
                              <p>
                                ¿Eliminar esta transcripción? Esta acción no se
                                puede deshacer.
                              </p>
                              <button
                                className="ui-button danger"
                                onClick={() =>
                                  void act(async () => {
                                    await workspace().deleteSession(entry.id);
                                    if (opened?.id === entry.id)
                                      setOpened(undefined);
                                    setConfirmDelete(undefined);
                                    setHistoryVersion((v) => v + 1);
                                    setNotice(
                                      "Transcripción eliminada del historial.",
                                    );
                                  })
                                }
                              >
                                Confirmar eliminación
                              </button>
                              <button
                                className="ui-button quiet"
                                onClick={() => setConfirmDelete(undefined)}
                              >
                                Conservar
                              </button>
                            </div>
                          )}
                        </article>
                      ))}
                    </div>
                    <nav
                      className="history-pagination"
                      aria-label="Páginas del historial"
                    >
                      <button
                        className="ui-button"
                        disabled={historyLoading || historyPage === 0}
                        onClick={() => setHistoryPage((p) => p - 1)}
                      >
                        Anterior
                      </button>
                      <span>Página {historyPage + 1}</span>
                      <button
                        className="ui-button"
                        disabled={historyLoading || !historyNext}
                        onClick={() => setHistoryPage((p) => p + 1)}
                      >
                        Siguiente
                      </button>
                    </nav>
                    <small className="history-limit">
                      La búsqueda consulta todo el historial. 20 sesiones por
                      página, ordenadas de más reciente a más antigua.
                    </small>
                  </section>
                  {opened ? (
                    renderReading()
                  ) : (
                    <div className="history-placeholder">
                      <BookOpen size={38} />
                      <h3>Un buen lugar para volver a leer.</h3>
                      <p>
                        Abre una transcripción para leerla con calma, recuperar
                        traducciones o exportarla.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
            {mode !== "history" && (
              <aside className="workspace-inspector">
                <button
                  className="ui-button"
                  onClick={() => navigate("models")}
                >
                  <SlidersHorizontal size={15} />
                  Modelos y rendimiento
                </button>
                <ConfigurationPanel
                  settings={s}
                  busy={busy}
                  sources={sources}
                  onChange={change}
                  onRefresh={refresh}
                  showSource={liveMode}
                  live={liveOperation}
                  hideLanguages={liveMode}
                  showFile={mode === "batch_files"}
                  hasTranslations={hasTranslation}
                />
                <div className="inspector-note">
                  <AudioLines size={17} />
                  <p>
                    {mode === "batch_files"
                      ? "Los archivos se procesan de uno en uno para cuidar los recursos de tu equipo."
                      : micIncluded
                        ? "Cada entrada conserva su etiqueta. «Mi micrófono» identifica esa entrada de audio, no a cada persona."
                        : "Solo se captura la fuente que elegiste. Tu micrófono permanece fuera de la sesión."}
                  </p>
                </div>
              </aside>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
