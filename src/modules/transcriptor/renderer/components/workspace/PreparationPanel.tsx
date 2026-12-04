import { useState } from "react";
import {
  Check,
  ShieldCheck,
  HardDrive,
  ArrowDownToLine,
  RefreshCw,
  Cpu,
  Trash2,
  X,
} from "lucide-react";
import type { WorkspaceState } from "../../../shared/workspace";
import { workspace } from "../../workspace";
export function PreparationPanel({
  state,
  busy,
  act,
}: {
  state: WorkspaceState;
  busy: boolean;
  act: (action: () => Promise<unknown>) => Promise<void>;
}) {
  const [confirm, setConfirm] = useState<string>();
  let gpu = "GPU sin comprobar";
  let ready = false;
  try {
    const doctor = JSON.parse(state.gpu ?? "{}");
    gpu =
      doctor.devices?.find((d: { type: string }) => d.type === "gpu")
        ?.description ?? "No se detectó una GPU compatible";
    ready = !!(
      doctor.accelerator_available && doctor.driver_runtime_compatible
    );
  } catch {}
  return (
    <section className="preparation-view">
      <div className="preparation-intro">
        <span className="eyebrow">PREPARA UNA VEZ. ÚSALO CUANDO QUIERAS.</span>
        <h2>Todo listo, en tu equipo.</h2>
        <p>
          Reconocimiento y traducción funcionan sin conexión después de
          descargar sus componentes.
        </p>
      </div>
      <div className="gpu-summary panel">
        <span className="resource-icon">
          <Cpu size={23} />
        </span>
        <div>
          <strong>{gpu}</strong>
          <p>
            {ready
              ? "Tu GPU está lista para trabajar."
              : "Revisa el controlador de tu tarjeta gráfica."}
          </p>
        </div>
        <span className={`availability ${ready ? "available" : ""}`}>
          {ready ? (
            <>
              <Check size={14} />
              Compatible
            </>
          ) : (
            "Sin comprobar"
          )}
        </span>
        {!ready && (
          <button
            className="ui-button"
            onClick={() => void act(() => workspace().gpuHelp())}
          >
            Abrir ayuda NVIDIA
          </button>
        )}
      </div>
      <div className="resource-grid">
        {state.components.map((c) => {
          const installed = c.status === "ready";
          const downloading = ["downloading", "verifying"].includes(c.status);
          const percent = Math.min(
            100,
            Math.round((c.downloaded / c.bytes) * 100),
          );
          return (
            <article className="panel resource-card" key={c.id}>
              <div className="resource-card-top">
                <span className="resource-icon">
                  {c.id === "asr" ? (
                    <Cpu size={23} />
                  ) : (
                    <span className="language-glyph">A↔文</span>
                  )}
                </span>
                <span
                  className={`availability ${installed ? "available" : ""}`}
                >
                  {installed ? (
                    <>
                      <Check size={13} />
                      Instalado
                    </>
                  ) : c.status === "checking" ? (
                    "Comprobando…"
                  ) : c.id === "asr" ? (
                    "Esencial"
                  ) : (
                    "Opcional"
                  )}
                </span>
              </div>
              <h3>
                {c.id === "translation-advanced"
                  ? "TranslateGemma 4B · GPU avanzada"
                  : c.id === "asr"
                    ? "Reconocimiento de voz"
                    : c.id === "translation-light"
                      ? "Traducción ligera GPU · FP16"
                      : c.id === "translation-compact"
                        ? "Traducción compacta · CPU Q8"
                        : "Traducción español ↔ inglés"}
              </h3>
              <p>
                {c.id === "translation-advanced"
                  ? "Modelo 4B local de Google (2026), español ↔ inglés. Más VRAM y una carga inicial mayor; usa Vulkan y se calienta antes de escuchar."
                  : c.id === "translation-light"
                    ? "Español ↔ inglés, GPU con la mitad de memoria de pesos frente a FP32. Descarga opcional; selecciona en Modelos y rendimiento."
                    : c.id === "asr"
                      ? "Convierte tu audio en texto con la GPU. Comparte el mismo motor entre subtítulos, lectura y archivos."
                      : c.id === "translation-compact"
                        ? "Español ↔ inglés en un solo paquete Q8. Alternativa CPU más pequeña para dejar la GPU disponible. Elige este modelo en Configuración."
                        : "Los dos idiomas en una sola preparación. GPU o CPU; reutiliza los modelos que ya instalaste."}
              </p>
              <div className="resource-facts">
                <span>
                  <HardDrive size={13} />
                  {Math.ceil(c.bytes / 1e6)} MB
                </span>
                <span>
                  <ShieldCheck size={13} />
                  Verificado
                </span>
              </div>
              {c.id === "translation-advanced" && (
                <p className="field-hint">
                  Al descargar este modelo aceptas los términos de Gemma.{" "}
                  <button
                    className="text-button"
                    onClick={() =>
                      void act(() => workspace().translationLicense())
                    }
                  >
                    Leer licencia de Google
                  </button>
                </p>
              )}
              {downloading ? (
                <div className="download-state">
                  <div>
                    <span>
                      {c.status === "verifying"
                        ? "Verificando archivos…"
                        : "Descargando componentes"}
                    </span>
                    <strong>{percent}%</strong>
                  </div>
                  <progress value={c.downloaded} max={c.bytes} />
                  <button
                    className="text-button"
                    onClick={() =>
                      void act(() => workspace().cancelInstall(c.id))
                    }
                  >
                    <X size={12} />
                    Cancelar descarga
                  </button>
                </div>
              ) : installed ? (
                <div className="resource-ready">
                  <Check size={16} />
                  <span>
                    Listo para usar. No necesitas descargarlo otra vez.
                  </span>
                </div>
              ) : (
                <button
                  className="ui-button primary"
                  disabled={c.status === "checking" || (busy&&c.id==="asr")}
                  onClick={() => void act(() => workspace().install(c.id))}
                >
                  {c.status === "error" ? (
                    <RefreshCw size={16} />
                  ) : (
                    <ArrowDownToLine size={16} />
                  )}{" "}
                  {c.status === "error"
                    ? "Reintentar descarga"
                    : "Descargar componente"}
                </button>
              )}
              {c.error && (
                <div className="inline-error" role="alert">
                  {c.error}
                </div>
              )}
              {installed && (
                <details className="resource-manage">
                  <summary>Administrar componente</summary>
                  {confirm === c.id ? (
                    <div className="confirmation-inline">
                      <p>
                        Se eliminará el modelo descargado. Tus transcripciones
                        se conservan.
                      </p>
                      <button
                        className="ui-button danger"
                        disabled={busy}
                        onClick={() =>
                          void act(async () => {
                            await workspace().removeComponent(c.id);
                            setConfirm(undefined);
                          })
                        }
                      >
                        Eliminar descarga
                      </button>
                      <button
                        className="ui-button quiet"
                        onClick={() => setConfirm(undefined)}
                      >
                        Conservar
                      </button>
                    </div>
                  ) : (
                    <button
                      className="text-button"
                      disabled={busy}
                      onClick={() => setConfirm(c.id)}
                    >
                      <Trash2 size={12} />
                      Eliminar componente
                    </button>
                  )}
                </details>
              )}
            </article>
          );
        })}
      </div>
      <div className="preparation-note">
        <ShieldCheck size={18} />
        <p>
          Si ya descargaste los componentes en la versión anterior, se
          reutilizan. Tus modelos, ajustes e historial se conservan.
        </p>
      </div>
      <details className="diagnostic-details">
        <summary>Detalles técnicos y licencias</summary>
        <div>
          {state.components.map((c) => (
            <p key={c.id}>
              {c.name} · {c.license}
            </p>
          ))}
          <pre>{state.gpu || "Diagnóstico no disponible"}</pre>
          <button
            className="ui-button"
            onClick={() => void act(() => workspace().gpuHelp())}
          >
            Controlador NVIDIA oficial
          </button>
        </div>
      </details>
    </section>
  );
}
