import { GeneralSettings } from "./components/GeneralSettings";
import { loadAppearance, applyAppearance } from "./preferences";
import { Suspense, useEffect, useState } from "react";
import type { ToolManifest } from "../contracts/tool";
import { useSetupStore } from "./store/useSetupStore";
import { HubView } from "./views/HubView";
import { OnboardingView } from "./views/OnboardingView";
import { Header } from "./components/layout/Header";
export interface ModuleViewProps {
  initialMode?: string;
  onBackToHub?: () => void;
}
export interface RendererModule {
  manifest: ToolManifest;
  View: React.ComponentType<ModuleViewProps>;
  Overlay?: React.ComponentType;
}
export function AppShell({
  modules,
  catalog,
}: {
  modules: RendererModule[];
  catalog: ToolManifest[];
}) {
  const { isSetupComplete, checkStatus } = useSetupStore();
  const [selection, setSelection] = useState<{ id: string; mode?: string }>();
  const [error, setError] = useState("");
  const [opening, setOpening] = useState(false);
  const [settings, setSettings] = useState(false);
  const overlay =
    window.location.hash === "#overlay"
      ? modules.find((m) => m.Overlay)
      : undefined;
  useEffect(() => {
    if (!overlay) {
      void checkStatus();
      applyAppearance(loadAppearance());
    }
    const media = window.matchMedia?.("(prefers-color-scheme: light)");
    const update = () => {
      if (!overlay) applyAppearance(loadAppearance());
    };
    media?.addEventListener?.("change", update);
    return () => media?.removeEventListener?.("change", update);
  }, [checkStatus, overlay]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSettings(false);
      if ((e.ctrlKey || e.metaKey) && e.key === ",") {
        e.preventDefault();
        setSettings((v) => !v);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const open = async (id: string, mode?: string) => {
    if (opening) return;
    setOpening(true);
    setError("");
    try {
      if (!modules.some((m) => m.manifest.id === id))
        throw new Error("Esta herramienta todavía no está disponible.");
      if (!window.tynAPI?.modules)
        throw new Error("Abre TYN como aplicación de escritorio.");
      await window.tynAPI.modules.activate(id);
      setSelection({ id, mode });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setOpening(false);
    }
  };
  const selected = modules.find((m) => m.manifest.id === selection?.id);

  if (overlay?.Overlay)
    return (
      <Suspense fallback={null}>
        <overlay.Overlay />
      </Suspense>
    );
  return (
    <div className="desktop-shell">
      <Header
        title={selected?.manifest.name.replace("AI ", "") ?? "Workspace"}
        onOpenSettings={() => setSettings(true)}
      />
      <div className="desktop-content">
        <Suspense
          fallback={
            <div className="app-loading" role="status">
              Abriendo tu herramienta…
            </div>
          }
        >
          {!isSetupComplete ? (
            <OnboardingView />
          ) : selected ? (
            <selected.View
              initialMode={selection?.mode}
              onBackToHub={() => setSelection(undefined)}
            />
          ) : (
            <HubView
              tools={catalog}
              onSelectTool={(id) => void open(id)}
              onSelectMode={(id, mode) => void open(id, mode)}
            />
          )}
        </Suspense>
      </div>
      {opening && (
        <div className="app-toast" role="status">
          Abriendo herramienta…
        </div>
      )}
      {error && (
        <div className="app-toast error" role="alert">
          {error}
        </div>
      )}
      {settings && <GeneralSettings onClose={() => setSettings(false)} />}
    </div>
  );
}
