import type {
  TranscriptorSettings,
  TranscriptItem,
} from "../../../shared/workspace";
import { defaultSubtitleStyle } from "../../../shared/workspace";
import { original, translated } from "../../workspace";
export function SubtitleBlock({
  settings,
  item,
  preview = false,
  status,
}: {
  settings: TranscriptorSettings;
  item?: TranscriptItem;
  preview?: boolean;
  status?: string;
}) {
  const style = { ...defaultSubtitleStyle, ...settings.subtitleStyle };
  const english = settings.sourceLanguage.startsWith("en");
  const first = item
    ? original(item)
    : preview
      ? english
        ? "Your words, without losing the thread."
        : "Tus palabras, sin perder el hilo."
      : (status ?? "Esperando voz…");
  const second = item
    ? translated(item)
    : english
      ? "Tus palabras, sin perder el hilo."
      : "Your words, without losing the thread.";
  const color = style.backgroundColor;
  const rgb = [1, 3, 5]
    .map((i) => parseInt(color.slice(i, i + 2), 16))
    .join(",");
  return (
    <div
      className="subtitle-block"
      style={{
        fontSize: settings.fontSize,
        fontWeight: style.fontWeight,
        fontFamily:
          style.fontFamily === "serif"
            ? "Georgia,serif"
            : style.fontFamily === "mono"
              ? "Consolas,monospace"
              : "Segoe UI,system-ui,sans-serif",
        textAlign: style.textAlign,
        background: `rgba(${rgb},${settings.opacity})`,
        textShadow: style.outline
          ? "-1px -1px 1px #000,1px -1px 1px #000,-1px 1px 1px #000,1px 1px 2px #000"
          : "none",
      }}
    >
      {settings.display !== "translation" && (
        <div
          className="subtitle-line original-line"
          style={{ color: style.originalColor }}
        >
          {first}
        </div>
      )}
      {settings.display !== "original" && (
        <div
          className="subtitle-line translated-line"
          style={{ color: style.translationColor }}
        >
          {item || preview ? second : first}
        </div>
      )}
    </div>
  );
}
