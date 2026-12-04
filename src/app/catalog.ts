import { ToolManifest } from "../platform/contracts/tool";
import { transcriptorManifest } from "../modules/transcriptor/manifest";
import { mediaConverterManifest } from "./planned-tools/media-converter/manifest";
import { systemAutomationsManifest } from "./planned-tools/system-automations/manifest";
import { ocrInspectorManifest } from "./planned-tools/ocr-inspector/manifest";

export const toolsList: ToolManifest[] = [
  transcriptorManifest,
  mediaConverterManifest,
  systemAutomationsManifest,
  ocrInspectorManifest,
];

export function getToolById(id: string): ToolManifest | undefined {
  return toolsList.find((tool) => tool.id === id);
}

export function filterTools(query: string): ToolManifest[] {
  if (!query || !query.trim()) {
    return [...toolsList];
  }

  const normalized = query.toLowerCase().trim();

  return toolsList.filter((tool) => {
    // 1. Tool name, description, id, badge, footer
    if (tool.name.toLowerCase().includes(normalized)) return true;
    if (tool.description.toLowerCase().includes(normalized)) return true;
    if (tool.id.toLowerCase().includes(normalized)) return true;
    if (tool.badge?.toLowerCase().includes(normalized)) return true;
    if (tool.footer?.toLowerCase().includes(normalized)) return true;

    // 2. Mode names, badges, descriptions
    if (
      tool.modes?.some(
        (mode) =>
          mode.name.toLowerCase().includes(normalized) ||
          (mode.description &&
            mode.description.toLowerCase().includes(normalized)) ||
          (mode.badge && mode.badge.toLowerCase().includes(normalized)),
      )
    ) {
      return true;
    }

    // 3. Command names, shortcuts
    if (
      tool.commands?.some(
        (cmd) =>
          cmd.name.toLowerCase().includes(normalized) ||
          (cmd.shortcut && cmd.shortcut.toLowerCase().includes(normalized)),
      )
    ) {
      return true;
    }

    return false;
  });
}

export {
  transcriptorManifest,
  mediaConverterManifest,
  systemAutomationsManifest,
  ocrInspectorManifest,
};
