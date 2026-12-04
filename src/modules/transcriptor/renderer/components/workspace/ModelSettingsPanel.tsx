import {
  performancePresets,
  matchesPreset,
} from "../../../shared/performance-presets";
import type {
  TranscriptorSettings,
  WorkspaceState,
} from "../../../shared/workspace";
export function ModelSettingsPanel({
  state,
  busy,
  onChange,
  onDownloads,
}: {
  state: WorkspaceState;
  busy: boolean;
  onChange: (patch: Partial<TranscriptorSettings>) => Promise<void>;
  onDownloads: () => void;
}) {
  const s = state.settings;
  const translationBusy=busy&&!(s.capturePaused&&Object.values(state.liveInputs??{}).length>0&&Object.values(state.liveInputs??{}).every(input=>input.status==="off"||input.status==="error"));
  const selected =
    s.translationModel === "advanced"
      ? "vulkan-advanced"
      : s.translationModel === "compact"
        ? "cpu-compact"
        : s.translationModel === "light"
          ? "dml-light"
          : `${s.translationDevice ?? "dml"}-standard`;
  let gpu = "GPU por comprobar";
  let recommendation = "Comprueba el controlador en Preparación.";
  try {
    const doctor = JSON.parse(state.gpu ?? "{}");
    const card = doctor.devices?.find(
      (d: { type: string }) => d.type === "gpu",
    );
    gpu = card?.description ?? gpu;
    if (card)
      recommendation =
        ((card.memory_free ?? 0) / 1073741824).toFixed(1) +
        " GB de VRAM disponibles al comprobar. " +
        (card.memory_free < 3 * 1073741824
          ? "Sugerencia: CPU Q8 para traducir y reservar GPU al audio."
          : "Sugerencia: directo equilibrado; GPU FP16 si necesitas menos memoria, CPU Q8 si priorizas dejar GPU libre.");
  } catch {}
  const component =
    s.translationModel === "advanced"
      ? "translation-advanced"
      : s.translationModel === "compact"
        ? "translation-compact"
        : s.translationModel === "light"
          ? "translation-light"
          : "translation";
  const installed =
    state.components.find((c) => c.id === component)?.status === "ready";
  return (
    <>
      <section className="panel preset-selection">
        <span className="eyebrow">CONFIGURAR EN UN PASO</span>
        <h2>Elige cómo quieres trabajar</h2>
        <p>
          El perfil cambia modelo, dispositivo y contexto juntos. No inicia la
          captura ni activa traducción por su cuenta.
        </p>
        <div className="preset-options">
          {performancePresets.map((p) => (
            <button
              key={p.id}
              className={`preset-option ${matchesPreset(s, p) ? "selected" : ""}`}
              aria-pressed={matchesPreset(s, p)}
              disabled={busy}
              onClick={() => void onChange(p.settings)}
            >
              <strong>{p.name}</strong>
              <span>{p.description}</span>
            </button>
          ))}
        </div>
        <p className="field-hint">
          Si el perfil necesita un modelo ausente, puedes descargarlo en
          Preparación. Tus entradas de audio y preferencias de guardado se
          conservan.
        </p>
        <p role="status">
          {installed
            ? "Modelo seleccionado listo para usar."
            : "Falta preparar el modelo seleccionado para este perfil."}
        </p>
        {!installed && (
          <button className="ui-button" onClick={onDownloads}>
            Preparar este modelo
          </button>
        )}
      </section>
      <details className="model-advanced">
        <summary>Ajustes avanzados · Personalizar el perfil</summary>
        <section className="model-settings">
          {busy && (
            <p role="status">
              {translationBusy?"Pausa las entradas para cambiar el traductor. Los perfiles de contexto se fijan al iniciar.":"Entradas pausadas: puedes cambiar el traductor y continuar esta misma sesión. El contexto de reconocimiento sigue fijo."}
            </p>
          )}
          <div className="panel">
            <span className="eyebrow">RECONOCIMIENTO</span>
            <h2>Audio → texto</h2>
            <p>Nemotron 3.5 · 0.6B Q8 · 742 MB · {gpu}</p>
            <p className="field-hint">{recommendation}</p>
            <p className="field-hint">
              Ya es la versión cuantizada disponible en el paquete oficial. Los
              perfiles cambian cuánto audio futuro espera; no descargan otro
              modelo. La transcripción sigue usando GPU.
            </p>
            <div className="profile-grid">
              <label>
                Perfil para directo
                <select
                  disabled={busy}
                  value={s.liveProfile ?? "balanced"}
                  onChange={(e) =>
                    void onChange({
                      liveProfile: e.target.value as
                        "fast" | "balanced" | "throughput",
                    })
                  }
                >
                  <option value="fast">
                    Respuesta rápida · Bloques de 320 ms
                  </option>
                  <option value="balanced">
                    Equilibrado · Bloques de 560 ms
                  </option>
                  <option value="throughput">
                    GPU con más contexto · Bloques de 1120 ms
                  </option>
                </select>
                <small>
                  Rápido espera menos audio y elimina las pausas artificiales
                  del traductor. Traduce borradores mientras hablas, que pueden
                  corregirse. Puede consumir más GPU; si no mantiene el ritmo,
                  usa Equilibrado o CPU Q8.
                </small>
              </label>
              <label>
                Perfil para archivos
                <select
                  disabled={busy}
                  value={s.fileProfile ?? "context"}
                  onChange={(e) =>
                    void onChange({
                      fileProfile: e.target.value as
                        "fast" | "balanced" | "context",
                    })
                  }
                >
                  <option value="fast">
                    Contexto corto · Bloques de 320 ms
                  </option>
                  <option value="balanced">Equilibrado</option>
                  <option value="context">
                    Contexto amplio · Bloques de 1120 ms
                  </option>
                </select>
                <small>
                  Más contexto usa bloques de audio más amplios. Puede ayudar
                  con audio ambiguo; no garantiza mejor resultado en cada
                  archivo.
                </small>
              </label>
            </div>
          </div>
          <div className="panel">
            <span className="eyebrow">TRADUCCIÓN ESPAÑOL ↔ INGLÉS</span>
            <h2>Texto → otro idioma</h2>
            <p>
              Elige tamaño y dispositivo. Se aplica al activar «Traducir
              localmente»; no cambia el reconocimiento.
            </p>
            <label>
              Modelo y dispositivo
              <select
                disabled={translationBusy}
                value={selected}
                onChange={(e) => {
                  const [device, model] = e.target.value.split("-");
                  void onChange({
                    translationDevice: device as "dml" | "cpu" | "vulkan",
                    translationModel: model as
                      "standard" | "light" | "compact" | "advanced",
                  });
                }}
              >
                <option value="vulkan-advanced">
                  GPU avanzada · TranslateGemma 4B · 2490 MB · 6 GB VRAM
                </option>
                <option value="dml-standard">
                  GPU · Completo FP32 · 905 MB · Instalación existente
                </option>
                <option value="dml-light">
                  GPU · Ligero FP16 · 459 MB · Menos memoria
                </option>
                <option value="cpu-compact">
                  CPU · Compacto Q8 · 239 MB · Dos hilos
                </option>
                <option value="cpu-standard">
                  CPU · Completo FP32 · 905 MB
                </option>
              </select>
            </label>
            {s.translationModel === "advanced" && (
              <p className="field-hint">
                Se calienta antes de iniciar la captura. Reserva unos 4 GB de
                VRAM libres para cargar traducción y reconocimiento juntos. El
                uso de GPU puede crecer con otros programas; el modelo permanece
                local y no usa API de pago.
              </p>
            )}
            <p className="field-hint">
              FP16 y Q8 son precisiones del mismo modelo, no niveles
              garantizados de calidad. Menos memoria no siempre significa más
              velocidad. En las pruebas cortas del equipo de referencia (GTX
              1660 Super), CPU Q8 fue más rápido que GPU FP32; sigue siendo una
              elección explícita.
            </p>
            {(s.translationDevice ?? "dml") === "dml" && (
              <label>
                Consumo de GPU
                <select
                  disabled={translationBusy}
                  value={s.translationPriority ?? "shared"}
                  onChange={(e) =>
                    void onChange({
                      translationPriority: e.target.value as
                        "shared" | "maximum",
                    })
                  }
                >
                  <option value="shared">
                    Compartido · Pausas para dejar margen
                  </option>
                  <option value="maximum">
                    Priorizar rapidez · Mayor uso de GPU
                  </option>
                </select>
                <small>
                  Respuesta rápida no añade pausas entre tokens. Los demás
                  perfiles respetan este control.
                </small>
              </label>
            )}
            <p role="status">
              {installed
                ? "Modelo seleccionado instalado."
                : "Este modelo requiere una descarga desde la app."}
            </p>
            <button className="ui-button" onClick={onDownloads}>
              Descargas y almacenamiento
            </button>
            <p className="field-hint">
              La traducción se muestra mientras se genera. Puede seguir
              retrasándose si el equipo no alcanza el ritmo del audio; cambiar a
              CPU Q8 libera la GPU para reconocer y para tus otros programas.
            </p>
          </div>
        </section>
      </details>
    </>
  );
}
