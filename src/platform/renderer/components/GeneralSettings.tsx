import { useState } from "react";
import { X } from "lucide-react";
import {
  loadAppearance,
  saveAppearance,
  defaultAppearance,
  type AppearancePreferences,
} from "../preferences";
export function GeneralSettings({ onClose }: { onClose: () => void }) {
  const [s, set] = useState(loadAppearance);
  const change = (patch: Partial<AppearancePreferences>) => {
    const next = { ...s, ...patch };
    set(next);
    saveAppearance(next);
  };
  return (
    <div
      className="general-settings-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="general-settings"
        role="dialog"
        aria-modal="true"
        aria-label="Configuración general de TYN"
      >
        <header>
          <div>
            <span className="eyebrow">PREFERENCIAS</span>
            <h2>Configuración general de TYN</h2>
          </div>
          <button
            className="icon-button"
            aria-label="Cerrar configuración"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </header>
        <label>
          Apariencia
          <select
            value={s.theme}
            onChange={(e) =>
              change({
                theme: e.target.value as AppearancePreferences["theme"],
              })
            }
          >
            <option value="dark">Oscuro</option>
            <option value="light">Claro</option>
            <option value="system">Seguir Windows</option>
          </select>
        </label>
        <label>
          Tamaño de interfaz
          <select
            value={s.zoom}
            onChange={(e) => change({ zoom: Number(e.target.value) })}
          >
            <option value={0.9}>90 %</option>
            <option value={1}>100 %</option>
            <option value={1.1}>110 %</option>
            <option value={1.2}>120 %</option>
          </select>
        </label>
        <label>
          Densidad
          <select
            value={s.density}
            onChange={(e) =>
              change({
                density: e.target.value as AppearancePreferences["density"],
              })
            }
          >
            <option value="comfortable">Cómoda</option>
            <option value="compact">Compacta</option>
          </select>
        </label>
        <label className="toggle-label">
          <input
            type="checkbox"
            checked={s.reduceMotion}
            onChange={(e) => change({ reduceMotion: e.target.checked })}
          />
          Reducir animaciones
        </label>
        <p>
          Audio, modelos, GPU/CPU y perfiles están en{" "}
          <strong>Transcriptor → Modelos y rendimiento</strong>. Las descargas
          están en Preparación. Estos ajustes de apariencia no cambian el tamaño
          de tus subtítulos.
        </p>
        <div className="general-settings-actions">
          <button
            className="ui-button"
            onClick={() => {
              set(defaultAppearance);
              saveAppearance(defaultAppearance);
            }}
          >
            Restablecer apariencia
          </button>
          <button className="ui-button primary" onClick={onClose}>
            Listo
          </button>
        </div>
      </section>
    </div>
  );
}
