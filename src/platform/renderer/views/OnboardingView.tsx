import { useState } from "react";
import { ArrowUpRight, Command, AudioLines, Check } from "lucide-react";
import { useSetupStore } from "../store/useSetupStore";
export interface OnboardingViewProps {
  onComplete?: () => void;
}
export function OnboardingView({ onComplete }: OnboardingViewProps) {
  const completeSetup = useSetupStore((s) => s.completeSetup);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const start = async () => {
    setBusy(true);
    try {
      await completeSetup();
      onComplete?.();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="welcome-page">
      <section className="welcome-copy">
        <div className="eyebrow">
          <Command size={16} />
          TOOLS YOU NEED
        </div>
        <h1>
          Un espacio.
          <br />
          Muchas posibilidades.
        </h1>
        <p>Tus herramientas de todos los días, juntas y a tu manera.</p>
        <button
          data-testid="welcome-start"
          className="ui-button primary large"
          disabled={busy}
          onClick={() => void start()}
        >
          {busy ? "Preparando tu espacio…" : "Abrir herramientas"}
          <ArrowUpRight size={18} />
        </button>
        {error && <p role="alert">{error}</p>}
        <small>Sin cuentas. Sin permisos hasta que los necesites.</small>
      </section>
      <section className="welcome-feature">
        <AudioLines size={40} />
        <span className="eyebrow">LA PRIMERA HERRAMIENTA</span>
        <h2>
          Del audio
          <br />a tus palabras.
        </h2>
        <p>Transcribe, traduce y lee con comodidad. Todo en tu equipo.</p>
        <div>
          <Check size={16} />
          Subtítulos en directo
        </div>
        <div>
          <Check size={16} />
          Original y traducción
        </div>
        <div>
          <Check size={16} />
          Tus archivos, en texto
        </div>
      </section>
    </main>
  );
}
export default OnboardingView;
