import { Minus, Square, X, Settings2, Command } from "lucide-react";
export interface HeaderProps {
  onOpenSettings?: () => void;
  title?: string;
}
export function Header({ onOpenSettings, title = "Workspace" }: HeaderProps) {
  const native = typeof window !== "undefined" && !!window.tynAPI;
  return (
    <header
      className="app-titlebar"
      style={{ WebkitAppRegion: "drag" } as React.CSSProperties}
    >
      <div className="titlebar-brand">
        <Command size={16} />
        <strong>TYN</strong>
        <span className="titlebar-context">{title}</span>
      </div>
      <span className="titlebar-status" data-testid="engine-status-pill">
        Herramientas bajo demanda
      </span>
      <div
        className="titlebar-actions"
        style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
      >
        {onOpenSettings && (
          <button
            data-testid="settings-button"
            aria-label="Configuración"
            title="Configuración"
            onClick={onOpenSettings}
          >
            <Settings2 size={15} />
          </button>
        )}
        {native && (
          <>
            <button
              aria-label="Minimizar"
              onClick={() => window.tynAPI.minimize()}
            >
              <Minus size={15} />
            </button>
            <button
              aria-label="Maximizar"
              onClick={() => window.tynAPI.maximize()}
            >
              <Square size={12} />
            </button>
            <button
              className="window-close"
              aria-label="Cerrar TYN"
              onClick={() => window.tynAPI.close()}
            >
              <X size={16} />
            </button>
          </>
        )}
      </div>
    </header>
  );
}
export default Header;
