import { useState } from "react";
import {
  SlidersHorizontal,
  Mic,
  MicOff,
  RefreshCw,
  ArrowLeftRight,
} from "lucide-react";
import type {
  TranscriptorSettings,
  ContentSelection,
  AudioSources,
  LanguageMode,
} from "../../../shared/workspace";
import { workspace, humanError } from "../../workspace";
const languages = [
  ["es-ES", "Español"],
  ["en-US", "English"],
  ["auto", "Detectar idioma"],
  ["fr-FR", "Français"],
  ["de-DE", "Deutsch"],
  ["pt-BR", "Português"],
  ["it-IT", "Italiano"],
  ["ja-JP", "日本語"],
  ["ko-KR", "한국어"],
];
export function ConfigurationPanel({
  settings: s,
  busy,
  sources,
  onChange: change,
  onRefresh: refresh,
  showSource = true,
  showFile = false,
  hasTranslations = false,
  live = false,
  hideLanguages = false,
}: {
  settings: TranscriptorSettings;
  busy: boolean;
  sources: AudioSources;
  onChange: (patch: Partial<TranscriptorSettings>) => Promise<void>;
  onRefresh: () => Promise<void>;
  showSource?: boolean;
  showFile?: boolean;
  hasTranslations?: boolean;
  live?: boolean;
  hideLanguages?: boolean;
}) {
  const [open, setOpen] = useState(() => window.innerWidth >= 1180),
    [testError, setTestError] = useState("");
  const locked = busy && !live,
    mic =
      s.source === "mic"
        ? s.microphoneEnabled !== false
        : !!s.includeMicrophone;
  const automatic = showFile && s.fileLanguage === "auto";
  const canTranslate =
    automatic ||
    (!showFile && (s.languageMode ?? "fixed") !== "fixed") ||
    ["es", "en"].includes(s.sourceLanguage.slice(0, 2));
  const devices = sources.devices.filter(
      (d) => d.kind === (s.source === "mic" ? "mic" : "system"),
    ),
    microphones = sources.devices.filter((d) => d.kind === "mic");
  const outputs: [ContentSelection, string][] = [
    ["original", "Original"],
    ["translation", "Solo traducción"],
    ["both", "Ambos"],
  ];
  const mode = s.microphoneLanguageMode ?? s.languageMode ?? "fixed";
  const test = (source?: "mic") => {
    setTestError("");
    void workspace()
      .testAudio(source)
      .catch((error) => setTestError(humanError(error)));
  };
  return (
    <details
      className="panel configuration-panel"
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>
        <span>
          <SlidersHorizontal size={16} />
          Configuración
        </span>
        <span className="configuration-summary">
          {(s.languageMode ?? "fixed") === "fixed"
            ? s.sourceLanguage.slice(0, 2).toUpperCase()
            : "AUTO"}
          {s.translate ? " → " + s.targetLanguage.toUpperCase() : ""}
        </span>
      </summary>
      <div className="configuration-content">
        {showSource && (
          <div className="settings-section">
            <div className="section-label">ENTRADAS DE AUDIO</div>
            <label>
              Origen de audio
              <select
                disabled={locked}
                value={s.source}
                onChange={(e) =>
                  void change({
                    source: e.target.value as TranscriptorSettings["source"],
                    deviceId: "",
                    pid: 0,
                    ...(e.target.value === "mic"
                      ? { includeMicrophone: false, microphoneEnabled: true }
                      : {}),
                  })
                }
              >
                <option value="process">Una aplicación</option>
                <option value="system">Audio del sistema</option>
                <option value="mic">Solo mi micrófono</option>
              </select>
            </label>
            {s.source === "process" ? (
              <label>
                Aplicación con audio
                <select
                  disabled={locked}
                  value={
                    sources.processes.some((p) => p.pid === s.pid) ? s.pid : 0
                  }
                  onChange={(e) => void change({ pid: Number(e.target.value) })}
                >
                  <option value={0}>
                    {s.pid && !sources.processes.some((p) => p.pid === s.pid)
                      ? "La aplicación anterior ya no está disponible"
                      : "Elige una aplicación"}
                  </option>
                  {sources.processes.map((p) => (
                    <option key={p.pid} value={p.pid}>
                      {p.name.replace(/\.exe$/i, "")} · {p.pid}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <label>
                {s.source === "mic" ? "Mi micrófono" : "Dispositivo de salida"}
                <select
                  disabled={locked}
                  value={s.deviceId}
                  onChange={(e) => void change({ deviceId: e.target.value })}
                >
                  <option value="">
                    {devices.find((d) => d.isDefault)?.name ??
                      "Predeterminado de Windows"}
                  </option>
                  {devices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button className="text-button" onClick={() => void refresh()}>
              <RefreshCw size={12} />
              Actualizar fuentes
            </button>
            <label className="toggle-label microphone-toggle">
              <input
                type="checkbox"
                disabled={locked}
                checked={mic}
                onChange={(e) =>
                  void change(
                    s.source === "mic"
                      ? { microphoneEnabled: e.target.checked }
                      : { includeMicrophone: e.target.checked },
                  )
                }
              />
              <span>
                <strong>
                  {s.source === "mic"
                    ? "Mi micrófono encendido"
                    : "Incluir mi micrófono"}
                </strong>
                <small>
                  {s.source === "mic"
                    ? "Se puede apagar sin finalizar la sesión"
                    : "Además del audio seleccionado"}
                </small>
              </span>
            </label>
            {mic && s.source !== "mic" && (
              <label>
                Mi micrófono
                <select
                  disabled={locked}
                  value={s.microphoneDeviceId ?? ""}
                  onChange={(e) =>
                    void change({ microphoneDeviceId: e.target.value })
                  }
                >
                  <option value="">
                    {microphones.find((d) => d.isDefault)?.name ??
                      "Micrófono predeterminado de Windows"}
                  </option>
                  {microphones.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {(mic || s.source === "mic") && (
              <>
                <label>
                  Modo de idioma del micrófono
                  <select
                    disabled={locked}
                    value={s.microphoneLanguageMode ?? "inherit"}
                    onChange={(e) =>
                      void change(
                        e.target.value === "inherit"
                          ? {
                              microphoneLanguageMode: undefined,
                              microphoneLanguage: undefined,
                            }
                          : {
                              microphoneLanguageMode: e.target
                                .value as LanguageMode,
                            },
                      )
                    }
                  >
                    <option value="inherit">Igual que la salida</option>
                    <option value="fixed">Fijo independiente</option>
                    <option value="stable">Automático estable</option>
                    <option value="continuous">
                      Automático continuo · experimental
                    </option>
                  </select>
                </label>
                {mode === "fixed" && (
                  <label>
                    Idioma del micrófono
                    <select
                      disabled={locked}
                      value={s.microphoneLanguage ?? s.sourceLanguage}
                      onChange={(e) =>
                        void change({
                          microphoneLanguage: e.target.value,
                          microphoneLanguageMode: "fixed",
                        })
                      }
                    >
                      {languages
                        .filter(([id]) => id !== "auto")
                        .map(([id, name]) => (
                          <option key={id} value={id}>
                            {name}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
              </>
            )}
            <button
              className="ui-button"
              disabled={busy}
              onClick={() => test()}
            >
              {s.source === "mic" ? "Probar micrófono" : "Probar entradas"} · 8
              s
            </button>
            {mic && s.source !== "mic" && (
              <button
                className="ui-button"
                disabled={busy}
                onClick={() => test("mic")}
              >
                Probar micrófono · 8 s
              </button>
            )}
            <small>
              Solo comprueba niveles: no transcribe ni guarda audio.
            </small>
            {testError && (
              <p className="field-hint" role="alert">
                {testError}
              </p>
            )}
            <div className={"input-explanation " + (mic ? "mic-included" : "")}>
              {mic ? <Mic size={15} /> : <MicOff size={15} />}
              <span>
                {mic
                  ? "Tu micrófono está incluido. Su texto se identifica como «TÚ»."
                  : "Tu micrófono no se captura. Solo se usa el audio seleccionado."}
              </span>
            </div>
          </div>
        )}
        {!hideLanguages && (
          <div className="settings-section">
            <div className="section-label">IDIOMAS</div>
            {showFile && (
              <label>
                Idioma del lote
                <select
                  disabled={busy}
                  value={s.fileLanguage ?? "selected"}
                  onChange={(e) =>
                    void change({
                      fileLanguage: e.target.value as "selected" | "auto",
                    })
                  }
                >
                  <option value="selected">Usar el idioma elegido</option>
                  <option value="auto">Detectar idioma por archivo</option>
                </select>
                <small>La detección es independiente para cada audio.</small>
              </label>
            )}
            {!automatic && (
              <label>
                Idioma original
                <select
                  disabled={locked}
                  value={s.sourceLanguage}
                  onChange={(e) =>
                    void change({
                      sourceLanguage: e.target.value,
                      ...(!["es", "en", "auto"].includes(
                        e.target.value.slice(0, 2),
                      ) && showFile
                        ? {
                            translate: false,
                            display: "original",
                            exportContent: "original",
                          }
                        : {}),
                    })
                  }
                >
                  {languages.map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {canTranslate ? (
              <label className="toggle-label">
                <input
                  type="checkbox"
                  disabled={locked}
                  checked={s.translate}
                  onChange={(e) =>
                    void change({
                      translate: e.target.checked,
                      save: s.save,
                      display: e.target.checked ? "both" : "original",
                      exportContent: e.target.checked ? "both" : "original",
                    })
                  }
                />
                <span>
                  <strong>Traducir localmente</strong>
                  <small>Sin conexión ni coste por uso</small>
                </span>
              </label>
            ) : (
              <p className="field-hint">
                La traducción local está disponible entre español e inglés.
              </p>
            )}
            {s.translate && (
              <label>
                {automatic ? "Traducir los archivos a" : "Idioma traducido"}
                <select
                  disabled={locked}
                  value={
                    automatic
                      ? (s.fileTargetLanguage ?? s.targetLanguage)
                      : s.targetLanguage
                  }
                  onChange={(e) =>
                    void change(
                      automatic
                        ? { fileTargetLanguage: e.target.value as "es" | "en" }
                        : { targetLanguage: e.target.value as "es" | "en" },
                    )
                  }
                >
                  <option value="es">Español</option>
                  <option value="en">English</option>
                </select>
                {automatic && (
                  <small>
                    Si ya está en ese idioma, se conserva el texto sin
                    retraducir.
                  </small>
                )}
              </label>
            )}
            {s.translate && !automatic && (
              <button
                className="ui-button"
                disabled={locked}
                onClick={() =>
                  void change({
                    languageMode: "fixed",
                    sourceLanguage:
                      s.targetLanguage === "en" ? "en-US" : "es-ES",
                    targetLanguage: s.sourceLanguage.startsWith("en")
                      ? "en"
                      : "es",
                  })
                }
              >
                <ArrowLeftRight size={14} />
                Intercambiar idiomas
              </button>
            )}
          </div>
        )}
        <div className="settings-section">
          <div className="section-label">LECTURA Y GUARDADO</div>
          {(s.translate || hasTranslations) && (
            <label>
              Mostrar
              <select
                value={s.display}
                onChange={(e) =>
                  void change(
                    e.target.value === "original"
                      ? {
                          display: "original",
                          translate: false,
                          exportContent: "original",
                        }
                      : {
                          display: e.target.value as ContentSelection,
                          translate: true,
                        },
                  )
                }
              >
                {outputs.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!showFile ? (
            <label>
              Guardar en historial
              <select
                disabled={busy}
                value={s.save}
                onChange={(e) =>
                  void change({
                    save: e.target.value as TranscriptorSettings["save"],
                  })
                }
              >
                <option value="none">No guardar historial</option>
                <option value="original">Solo original</option>
                <option value="translation">Solo traducción</option>
                <option value="both">Original y traducción</option>
              </select>
            </label>
          ) : (
            <p className="field-hint">
              Los resultados del lote se guardan automáticamente en el
              historial. El audio original no se copia; la conversión temporal
              se elimina al terminar.
            </p>
          )}
          {s.save === "translation" && !s.translate && !showFile && (
            <p className="field-hint">
              El guardado es solo de traducción: mientras esté apagada, el
              original nuevo solo queda en pantalla.
            </p>
          )}
          <p className="field-hint">
            {live
              ? "Entradas, idiomas y traducción cambian en vivo. El guardado se fija al iniciar."
              : busy
                ? "Detén la operación para cambiar estas preferencias."
                : "Estas preferencias se aplican al iniciar."}
          </p>
        </div>
      </div>
    </details>
  );
}
