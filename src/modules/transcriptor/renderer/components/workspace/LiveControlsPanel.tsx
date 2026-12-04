import {
  ArrowLeftRight,
  Mic,
  MicOff,
  Pause,
  Play,
  RefreshCw,
} from "lucide-react";
import type {
  TranscriptorSettings,
  WorkspaceState,
  LanguageMode,
} from "../../../shared/workspace";
import { workspace } from "../../workspace";
const name = (language?: string) =>
  language?.startsWith("es")
    ? "Español"
    : language?.startsWith("en")
      ? "English"
      : (language ?? "Detectando…");
export function LiveControlsPanel({
  state,
  active,
  onChange,
  onAction,
}: {
  state: WorkspaceState;
  active: boolean;
  onChange: (patch: Partial<TranscriptorSettings>) => Promise<void>;
  onAction: (action: () => Promise<unknown>) => void;
}) {
  const s = state.settings,
    mode = s.languageMode ?? (s.sourceLanguage === "auto" ? "stable" : "fixed");
  const mic =
    s.source === "mic" ? s.microphoneEnabled !== false : !!s.includeMicrophone;
  const detected =
    state.liveLanguages?.[s.source === "mic" ? "mic" : "output"]?.language;
  return (
    <section
      className="panel live-controls"
      aria-label="Controles de la sesión"
    >
      <div className="live-controls-fields">
        <label>
          Idioma del directo
          <select
            aria-label="Modo de idioma"
            value={mode}
            onChange={(e) =>
              void onChange({
                languageMode: e.target.value as LanguageMode,
                sourceLanguage:
                  s.sourceLanguage === "auto" ? "es-ES" : s.sourceLanguage,
              })
            }
          >
            <option value="fixed">Fijo</option>
            <option value="stable">Automático estable · recomendado</option>
            <option value="continuous">
              Automático continuo · experimental
            </option>
          </select>
        </label>
        {mode === "fixed" && (
          <label>
            Idioma original
            <select
              value={s.sourceLanguage}
              onChange={(e) =>
                void onChange({
                  sourceLanguage: e.target.value,
                  ...(!["es", "en"].includes(e.target.value.slice(0, 2))
                    ? {
                        translate: false,
                        display: "original",
                        exportContent: "original",
                      }
                    : {}),
                })
              }
            >
              <option value="es-ES">Español</option>
              <option value="en-US">English</option>
              <option value="fr-FR">Français</option>
              <option value="de-DE">Deutsch</option>
              <option value="pt-BR">Português</option>
              <option value="it-IT">Italiano</option>
              <option value="ja-JP">日本語</option>
              <option value="ko-KR">한국어</option>
            </select>
          </label>
        )}
        <label className="toggle-label">
          <input
            type="checkbox"
            disabled={
              mode === "fixed" &&
              !["es", "en"].includes(s.sourceLanguage.slice(0, 2))
            }
            checked={s.translate}
            onChange={(e) =>
              void onChange({
                translate: e.target.checked,
                display: e.target.checked ? "both" : "original",
                exportContent: e.target.checked ? "both" : "original",
              })
            }
          />
          <span>
            <strong>Traducir en directo</strong>
            <small>
              {s.translate
                ? "Solo lo nuevo · anteriores a petición"
                : "Original sin traducción"}
            </small>
          </span>
        </label>
        {s.translate && (
          <>
            <label>
              Idioma de destino
              <select
                value={s.targetLanguage}
                onChange={(e) =>
                  void onChange({
                    targetLanguage: e.target.value as "es" | "en",
                  })
                }
              >
                <option value="es">Español</option>
                <option value="en">English</option>
              </select>
            </label>
            <button
              className="ui-button"
              title="Intercambiar y fijar los idiomas"
              onClick={() =>
                void onChange({
                  languageMode: "fixed",
                  sourceLanguage: s.targetLanguage === "en" ? "en-US" : "es-ES",
                  targetLanguage: (detected ?? s.sourceLanguage).startsWith(
                    "en",
                  )
                    ? "en"
                    : "es",
                })
              }
            >
              <ArrowLeftRight size={14} />
              Intercambiar idiomas
            </button>
          </>
        )}
        <button
          className="ui-button"
          aria-pressed={mic}
          onClick={() =>
            void onChange(
              s.source === "mic"
                ? { microphoneEnabled: !mic }
                : { includeMicrophone: !mic },
            )
          }
        >
          {mic ? <Mic size={15} /> : <MicOff size={15} />}Mi micrófono:{" "}
          {mic ? "encendido" : "apagado"}
        </button>
        {active && (
          <button
            className="ui-button"
            onClick={() => void onChange({ capturePaused: !s.capturePaused })}
          >
            {s.capturePaused ? <Play size={14} /> : <Pause size={14} />}{" "}
            {s.capturePaused ? "Continuar sesión" : "Pausar entradas"}
          </button>
        )}
      </div>
      {mode !== "fixed" && (
        <small>
          Observa varias frases y al menos 8 s de voz por entrada.{" "}
          {mode === "continuous"
            ? "Reevalúa al cerrar frases; no cambia el idioma predominante por una palabra suelta."
            : "Mantiene el idioma detectado hasta que lo cambies o vuelvas a detectar."}
        </small>
      )}
      {active && (
        <div className="live-input-status">
          {Object.entries(state.liveInputs ?? {}).map(([id, input]) => {
            const language = state.liveLanguages?.[id];
            const label =
              input.status === "listening"
                ? "Capturando"
                : input.status === "off"
                  ? "Apagada"
                  : input.status === "error"
                    ? "Sin conexión"
                    : input.status === "reconfiguring"
                      ? "Aplicando cambio…"
                      : "Conectando…";
            return (
              <div key={id}>
                <strong>{id === "mic" ? "TÚ · Micrófono" : "Salida"}</strong>
                <span>
                  {label} ·{" "}
                  {language?.status === "detecting"
                    ? "Detectando idioma…"
                    : name(language?.language)}
                </span>
                {input.error && <small role="alert">{input.error}</small>}
                {input.status === "error" && (
                  <button
                    className="text-button"
                    onClick={() =>
                      onAction(() =>
                        workspace().reconnectInput(id as "output" | "mic"),
                      )
                    }
                  >
                    <RefreshCw size={12} />
                    Reconectar
                  </button>
                )}
                {language?.mode !== "fixed" && input.status === "listening" && (
                  <button
                    className="text-button"
                    onClick={() =>
                      onAction(() =>
                        workspace().reconnectInput(id as "output" | "mic"),
                      )
                    }
                  >
                    Volver a detectar
                  </button>
                )}
                {language?.language && language.mode !== "fixed" && (
                  <button
                    className="text-button"
                    onClick={() =>
                      void onChange(
                        id === "mic"
                          ? {
                              microphoneLanguageMode: "fixed",
                              microphoneLanguage: language.language,
                            }
                          : {
                              languageMode: "fixed",
                              sourceLanguage: language.language,
                            },
                      )
                    }
                  >
                    Fijar {name(language.language)}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
      {s.translate && (
        <div className="translation-live-state" role="status">
          {state.translationRuntime?.status === "loading"
            ? "Preparando traductor; el reconocimiento sigue activo."
            : state.translationRuntime?.status === "error"
              ? state.translationRuntime.error
              : state.translationRuntime?.status === "ready"
                ? "Traducción disponible."
                : "Esperando voz e idioma para traducir."}
          <button
            className="ui-button"
            disabled={state.backfillActive||!state.sessionId}
            onClick={() => onAction(() => workspace().translatePrevious())}
          >
            {state.backfillActive
              ? "Traduciendo anteriores…"
              : "Traducir anteriores sin traducción"}
          </button>
        </div>
      )}
    </section>
  );
}
