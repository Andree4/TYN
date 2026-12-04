import { Paintbrush, RotateCcw } from "lucide-react";
import type {
  TranscriptorSettings,
  SubtitleStyle,
} from "../../../shared/workspace";
import { defaultSubtitleStyle } from "../../../shared/workspace";
export function SubtitleStylePanel({
  settings: s,
  onChange,
}: {
  settings: TranscriptorSettings;
  onChange: (patch: Partial<TranscriptorSettings>) => Promise<void>;
}) {
  const style = { ...defaultSubtitleStyle, ...s.subtitleStyle };
  const update = (patch: Partial<SubtitleStyle>) =>
    void onChange({ subtitleStyle: { ...style, ...patch } });
  return (
    <section className="panel style-panel">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">A TU GUSTO</span>
          <h2>
            <Paintbrush size={16} />
            Estilo de subtítulos
          </h2>
        </div>
        <button
          className="icon-button"
          aria-label="Restablecer estilo de subtítulos"
          title="Restablecer estilo"
          onClick={() =>
            void onChange({
              subtitleStyle: { ...defaultSubtitleStyle },
              fontSize: 26,
              opacity: 0.4,
            })
          }
        >
          <RotateCcw size={14} />
        </button>
      </div>
      <div className="preset-row">
        <button
          className="ui-button"
          onClick={() =>
            void onChange({
              subtitleStyle: { ...defaultSubtitleStyle },
              fontSize: 26,
              opacity: 0.4,
            })
          }
        >
          Esencial
        </button>
        <button
          className="ui-button"
          onClick={() =>
            void onChange({
              subtitleStyle: {
                ...defaultSubtitleStyle,
                originalColor: "#FFFFFF",
                translationColor: "#F4DB9B",
                fontWeight: 600,
              },
              fontSize: 28,
              opacity: 0.8,
            })
          }
        >
          Cine
        </button>
        <button
          className="ui-button"
          onClick={() =>
            void onChange({
              subtitleStyle: {
                ...defaultSubtitleStyle,
                originalColor: "#FFFFFF",
                translationColor: "#FFFFFF",
                fontWeight: 600,
              },
              fontSize: 30,
              opacity: 1,
            })
          }
        >
          Alto contraste
        </button>
      </div>
      <div className="settings-grid">
        <label>
          Texto original
          <input
            aria-label="Color del original"
            type="color"
            value={style.originalColor}
            onChange={(e) => update({ originalColor: e.target.value })}
          />
        </label>
        {s.display !== "original" && (
          <label>
            Traducción
            <input
              aria-label="Color de la traducción"
              type="color"
              value={style.translationColor}
              onChange={(e) => update({ translationColor: e.target.value })}
            />
          </label>
        )}
        <label>
          Fondo
          <input
            aria-label="Color del fondo"
            type="color"
            value={style.backgroundColor}
            onChange={(e) => update({ backgroundColor: e.target.value })}
          />
        </label>
        <label>
          Tipografía
          <select
            value={style.fontFamily}
            onChange={(e) =>
              update({
                fontFamily: e.target.value as SubtitleStyle["fontFamily"],
              })
            }
          >
            <option value="sans">Sans serif</option>
            <option value="serif">Serif</option>
            <option value="mono">Monoespaciada</option>
          </select>
        </label>
        <label>
          Peso
          <select
            value={style.fontWeight}
            onChange={(e) =>
              update({
                fontWeight: Number(
                  e.target.value,
                ) as SubtitleStyle["fontWeight"],
              })
            }
          >
            <option value={400}>Normal</option>
            <option value={500}>Medio</option>
            <option value={600}>Seminegrita</option>
            <option value={700}>Negrita</option>
          </select>
        </label>
        <label>
          Alineación
          <select
            value={style.textAlign}
            onChange={(e) =>
              update({
                textAlign: e.target.value as SubtitleStyle["textAlign"],
              })
            }
          >
            <option value="left">Izquierda</option>
            <option value="center">Centro</option>
            <option value="right">Derecha</option>
          </select>
        </label>
      </div>
      <label className="range-label">
        Tamaño de letra <span>{s.fontSize} px</span>
        <input
          type="range"
          min={14}
          max={64}
          value={s.fontSize}
          onChange={(e) => void onChange({ fontSize: Number(e.target.value) })}
        />
      </label>
      <label className="range-label">
        Opacidad del fondo <span>{Math.round(s.opacity * 100)} %</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={s.opacity}
          onChange={(e) => void onChange({ opacity: Number(e.target.value) })}
        />
      </label>
      <label className="range-label">
        Ancho del overlay <span>{s.overlayWidth ?? 760} px</span>
        <input
          aria-label="Ancho del overlay"
          type="range"
          min={420}
          max={2560}
          step={10}
          value={s.overlayWidth ?? 760}
          onChange={(e) =>
            void onChange({ overlayWidth: Number(e.target.value) })
          }
        />
      </label>
      <label className="range-label">
        Alto del overlay <span>{s.overlayHeight ?? 220} px</span>
        <input
          aria-label="Alto del overlay"
          type="range"
          min={90}
          max={1440}
          step={10}
          value={s.overlayHeight ?? 220}
          onChange={(e) =>
            void onChange({ overlayHeight: Number(e.target.value) })
          }
        />
      </label>
      <p className="field-hint">
        También puedes desbloquear el overlay y arrastrar sus bordes o esquinas.
        La posición y el tamaño se guardan.
      </p>
      <label className="toggle-label">
        <input
          type="checkbox"
          checked={style.outline}
          onChange={(e) => update({ outline: e.target.checked })}
        />
        <span>Contorno para mejorar la lectura</span>
      </label>
    </section>
  );
}
