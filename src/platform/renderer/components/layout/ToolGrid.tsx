import {
  Mic,
  Film,
  Cpu,
  ScanText,
  ArrowUpRight,
  LockKeyhole,
} from "lucide-react";
import type { ToolManifest } from "../../../contracts/tool";
export interface ToolGridProps {
  tools: ToolManifest[];
  selectedIndex?: number;
  onSelectTool?: (id: string) => void;
  onSelectMode?: (id: string, mode: string) => void;
}
const icons: Record<string, typeof Mic> = { Mic, Film, Cpu, ScanText };
export function ToolGrid({
  tools,
  selectedIndex,
  onSelectTool,
  onSelectMode,
}: ToolGridProps) {
  return (
    <div className="tool-grid">
      {tools.map((tool, index) => {
        const Icon = icons[tool.icon] ?? Mic;
        const available = tool.status !== "coming_soon";
        return (
          <article
            key={tool.id}
            data-testid={`tool-card-${tool.id}`}
            className={`tool-card ${available ? "tool-featured" : ""} ${selectedIndex === index ? "keyboard-selected" : ""}`}
          >
            <div className="tool-card-top">
              <span className="tool-icon">
                <Icon size={23} />
              </span>
              <span className={`availability ${available ? "available" : ""}`}>
                {available ? "Disponible" : "En desarrollo"}
              </span>
            </div>
            <h2>{tool.name.replace("AI ", "")}</h2>
            <p>{tool.description}</p>
            {available && tool.modes && (
              <div className="tool-modes">
                {tool.modes.map((mode) => (
                  <button
                    key={mode.id}
                    data-testid={`mode-chip-${mode.id}`}
                    onClick={() => onSelectMode?.(tool.id, mode.id)}
                    title={mode.description}
                  >
                    {mode.name.replace(" Fantasma", "")}
                  </button>
                ))}
              </div>
            )}
            <div className="tool-card-bottom">
              <span>
                {available
                  ? "Audio, texto y traducción local"
                  : "Una próxima herramienta de TYN"}
              </span>
              <button
                className={available ? "ui-button primary" : "ui-button quiet"}
                disabled={!available}
                onClick={() => onSelectTool?.(tool.id)}
              >
                {available ? (
                  <>
                    <span>Abrir herramienta</span>
                    <ArrowUpRight size={16} />
                  </>
                ) : (
                  <>
                    <LockKeyhole size={14} />
                    <span>Próximamente</span>
                  </>
                )}
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
export default ToolGrid;
