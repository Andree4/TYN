import { useState, useMemo, useEffect } from "react";
import {
  Search,
  AudioLines,
  ArrowUpRight,
  Monitor,
  Keyboard,
  X,
} from "lucide-react";
import type { ToolManifest } from "../../contracts/tool";
import { ToolGrid } from "../components/layout/ToolGrid";
export interface HubViewProps {
  tools?: ToolManifest[];
  SettingsView?: React.ComponentType<{ isOpen: boolean; onClose: () => void }>;
  onSelectTool?: (id: string) => void;
  onSelectMode?: (id: string, mode: string) => void;
  onOpenSettings?: () => void;
}
export function HubView({
  tools = [],
  onSelectTool,
  onSelectMode,
}: HubViewProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const filtered = useMemo(
    () =>
      tools.filter(
        (t) =>
          (category === "all" || t.category === category) &&
          [t.name, t.description, ...(t.modes?.map((m) => m.name) ?? [])]
            .join(" ")
            .toLocaleLowerCase()
            .includes(query.trim().toLocaleLowerCase()),
      ),
    [tools, query, category],
  );
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        document
          .querySelector<HTMLInputElement>('[data-testid="omnibar-input"]')
          ?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className="hub-layout" data-testid="hub-screen">
      <main className="hub-scroll">
        <div className="hub-content">
          <div className="eyebrow">WORKSPACE</div>
          <div className="hub-heading">
            <div>
              <h1>
                Tus herramientas.
                <br />
                <span>A tu manera.</span>
              </h1>
              <p>Elige qué quieres hacer. TYN se ocupa del resto.</p>
            </div>
            <div className="local-note">
              <Monitor size={19} />
              <span>
                En tu equipo<strong>Sin cuentas. Sin suscripciones.</strong>
              </span>
            </div>
          </div>
          <div className="catalog-heading">
            <h2>
              {category === "audio" ? "Audio y texto" : "Explora tu colección"}{" "}
              <span>{filtered.length.toString().padStart(2, "0")}</span>
            </h2>
            <div className="catalog-search">
              <Search size={17} />
              <input
                aria-label="Buscar herramientas"
                data-testid="omnibar-input"
                placeholder="Buscar herramienta…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query ? (
                <button
                  aria-label="Limpiar búsqueda"
                  onClick={() => setQuery("")}
                >
                  <X size={14} />
                </button>
              ) : (
                <kbd>Ctrl K</kbd>
              )}
            </div>
          </div>
          {filtered.length ? (
            <ToolGrid
              tools={filtered}
              onSelectTool={onSelectTool}
              onSelectMode={onSelectMode}
            />
          ) : (
            <div className="empty-state">
              <Search size={28} />
              <h3>No encontramos esa herramienta</h3>
              <p>Prueba con otro nombre o vuelve a ver la colección.</p>
              <button
                className="ui-button"
                onClick={() => {
                  setQuery("");
                  setCategory("all");
                }}
              >
                Ver herramientas
              </button>
            </div>
          )}
          <section className="workspace-notes">
            <div>
              <Keyboard size={20} />
              <strong>Menos pasos, más espacio</strong>
              <p>
                Configura cada herramienta una vez. Tus preferencias se quedan
                contigo.
              </p>
            </div>
            <div>
              <AudioLines size={20} />
              <strong>Empieza por una transcripción</strong>
              <p>
                Subtítulos en directo, lectura en dos idiomas o un archivo que
                convertir en texto.
              </p>
              <button onClick={() => onSelectTool?.("transcriptor")}>
                Abrir Transcriptor <ArrowUpRight size={15} />
              </button>
            </div>
          </section>
          <footer className="workspace-footer">
            <span>TYN / Tools You Need</span>
            <span>Diseñado para tu día a día.</span>
          </footer>
        </div>
      </main>
    </div>
  );
}
export default HubView;
