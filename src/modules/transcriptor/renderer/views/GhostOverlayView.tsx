import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Grip, Lock, EyeOff, Mic } from "lucide-react";
import { useWorkspace } from "../workspace";
import { useCaptionFrame } from "../use-caption-frame";
import { defaultSettings } from "../../shared/workspace";
import { SubtitleBlock } from "../components/workspace/SubtitleBlock";
import { TranscriptPanel } from "../components/workspace/TranscriptPanel";
import { defaultSubtitleStyle } from "../../shared/workspace";
import "../workspace.css";
export default function GhostOverlayView() {
  const { snapshot, error } = useWorkspace();
  const [locked, setLocked] = useState(true);
  const [layout, setLayout] = useState<"subtitles" | "columns">("subtitles");
  const [follow, setFollow] = useState(true);
  const scroll = useRef<HTMLDivElement>(null);
  const receiveState = (s: {
    locked: boolean;
    layout?: "subtitles" | "columns";
  }) => {
    setLocked(s.locked);
    setLayout(s.layout ?? "subtitles");
  };
  useEffect(() => {
    document.documentElement.dataset.overlay = "true";
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    let alive = true;
    void window.tynAPI.overlay
      .state()
      .then((s) => {
        if (alive) receiveState(s);
      })
      .catch(() => {});
    const off = window.tynAPI.overlay.onStateChanged((s) => receiveState(s));
    return () => {
      alive = false;
      off();
    };
  }, []);
  const settings = snapshot?.state.settings ?? defaultSettings;
  const item = useCaptionFrame(snapshot?.segments ?? [], settings.display);
  const style = { ...defaultSubtitleStyle, ...settings.subtitleStyle };
  useLayoutEffect(() => {
    if (follow && scroll.current)
      scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [snapshot?.segments, follow]);
  return (
    <main
      className={`transcriptor-overlay ${layout === "columns" ? "columns-overlay" : ""}`}
    >
      {!locked && (
        <div className="overlay-handle">
          <span>
            <Grip size={14} />
            Arrastra para mover
            {item?.source === "mic" && (
              <span className="overlay-source">
                <Mic size={11} />
                Mi micrófono
              </span>
            )}
          </span>
          <div>
            {layout === "columns" && (
              <label className="overlay-follow">
                <input
                  type="checkbox"
                  checked={follow}
                  onChange={(e) => setFollow(e.target.checked)}
                />
                Seguir texto
              </label>
            )}
            <button
              aria-label="Bloquear overlay"
              onClick={() => void window.tynAPI.overlay.toggleLock()}
            >
              <Lock size={13} />
              Bloquear
            </button>
            <button
              aria-label="Ocultar overlay"
              onClick={() => void window.tynAPI.overlay.close()}
            >
              <EyeOff size={13} />
              Ocultar
            </button>
          </div>
        </div>
      )}
      {layout === "columns" ? (
        <div
          className="overlay-reading"
          style={
            {
              fontSize: settings.fontSize,
              fontWeight: style.fontWeight,
              textAlign: style.textAlign,
              fontFamily:
                style.fontFamily === "serif"
                  ? "Georgia,serif"
                  : style.fontFamily === "mono"
                    ? "Consolas,monospace"
                    : "Segoe UI,sans-serif",
              background: `color-mix(in srgb, ${style.backgroundColor} ${settings.opacity * 100}%, transparent)`,
              textShadow: style.outline ? "0 1px 2px #000" : "none",
              "--reading-original": style.originalColor,
              "--reading-translation": style.translationColor,
            } as import("react").CSSProperties
          }
          onWheel={() => setFollow(false)}
          onScrollCapture={(e) => {
            const target = e.target as HTMLElement;
            if (
              target.scrollHeight - target.scrollTop - target.clientHeight >
              50
            )
              setFollow(false);
          }}
        >
          <TranscriptPanel
            items={snapshot?.segments ?? []}
            display={settings.display}
            targetLanguage={settings.targetLanguage}
            scroll={scroll}
          />
        </div>
      ) : (
        <SubtitleBlock
          settings={settings}
          item={item}
          status={
            error ||
            snapshot?.state.error ||
            (snapshot?.state.status === "paused"
              ? "Entradas pausadas"
              : snapshot?.state.status === "listening"
              ? "Esperando voz…"
              : "Inicia una sesión desde Transcriptor")
          }
        />
      )}
    </main>
  );
}
