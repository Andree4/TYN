import type { TranscriptorSettings } from "./workspace";
export const performancePresets: {
  id: string;
  name: string;
  description: string;
  settings: Partial<TranscriptorSettings>;
}[] = [
  {
    id: "advanced-gpu",
    name: "GPU avanzada · TranslateGemma",
    description:
      "Modelo 4B de 2026, con calentamiento antes de escuchar. Descarga de 2,49 GB y GPU de 6 GB con margen de VRAM.",
    settings: {
      translationDevice: "vulkan",
      translationModel: "advanced",
      translationPriority: "maximum",
      liveProfile: "throughput",
      fileProfile: "context",
    },
  },
  {
    id: "live-gpu-throughput",
    name: "GPU con más contexto",
    description:
      "Usa bloques de 1120 ms y traducción GPU sin pausas. Reduce llamadas pequeñas al motor; espera más audio para cada bloque.",
    settings: {
      translationDevice: "dml",
      translationModel: "standard",
      translationPriority: "maximum",
      liveProfile: "throughput",
      fileProfile: "context",
    },
  },
  {
    id: "live-gpu",
    name: "Directo con GPU",
    description:
      "Respuestas y borradores rápidos. Reutiliza el modelo completo; mayor uso de GPU.",
    settings: {
      translationDevice: "dml",
      translationModel: "standard",
      translationPriority: "maximum",
      liveProfile: "fast",
      fileProfile: "context",
    },
  },
  {
    id: "multitask",
    name: "Directo y multitarea",
    description:
      "Reconocimiento GPU + traducción CPU Q8. Deja margen a otros programas; requiere el compacto.",
    settings: {
      translationDevice: "cpu",
      translationModel: "compact",
      translationPriority: "shared",
      liveProfile: "fast",
      fileProfile: "context",
    },
  },
  {
    id: "gpu-memory",
    name: "Menos memoria de GPU",
    description:
      "Traducción FP16 y uso compartido. Ahorra VRAM; no garantiza más velocidad.",
    settings: {
      translationDevice: "dml",
      translationModel: "light",
      translationPriority: "shared",
      liveProfile: "balanced",
      fileProfile: "context",
    },
  },
  {
    id: "files",
    name: "Archivos con más contexto",
    description:
      "Bloques amplios y modelo completo. Prioriza contexto sin buscar respuesta inmediata.",
    settings: {
      translationDevice: "dml",
      translationModel: "standard",
      translationPriority: "shared",
      liveProfile: "balanced",
      fileProfile: "context",
    },
  },
];
export function matchesPreset(
  settings: TranscriptorSettings,
  preset: (typeof performancePresets)[number],
): boolean {
  return Object.entries(preset.settings).every(
    ([key, value]) => settings[key as keyof TranscriptorSettings] === value,
  );
}
