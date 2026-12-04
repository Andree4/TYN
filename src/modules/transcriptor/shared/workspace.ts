import type { ComponentStatus } from "../../../platform/contracts/components";
export type ContentSelection = "original" | "translation" | "both";
export type LanguageMode = "fixed" | "stable" | "continuous";
export interface LiveLanguageState {
  mode: LanguageMode;
  status: "fixed" | "detecting" | "stable";
  language?: string;
  candidate?: string;
  speechSeconds: number;
}
export function speakerForSource(source: string): "TÚ" | "SYSTEM" | "BATCH" {
  return source === "mic" || source === "TÚ"
    ? "TÚ"
    : source === "file" || source === "BATCH"
      ? "BATCH"
      : "SYSTEM";
}
export type WorkspaceMode = "ghost" | "persistent" | "batch_files" | "history";
export interface SubtitleStyle {
  originalColor: string;
  translationColor: string;
  backgroundColor: string;
  fontFamily: "sans" | "serif" | "mono";
  fontWeight: 400 | 500 | 600 | 700;
  textAlign: "left" | "center" | "right";
  outline: boolean;
}
export const defaultSubtitleStyle: SubtitleStyle = {
  originalColor: "#FAFAFA",
  translationColor: "#93E8BC",
  backgroundColor: "#000000",
  fontFamily: "sans",
  fontWeight: 500,
  textAlign: "center",
  outline: true,
};
export interface TranscriptorSettings {
  source: "mic" | "system" | "process";
  deviceId: string;
  pid: number;
  includeMicrophone?: boolean;
  microphoneDeviceId?: string;
  microphoneEnabled?: boolean;
  capturePaused?: boolean;
  languageMode?: LanguageMode;
  microphoneLanguageMode?: LanguageMode;
  microphoneLanguage?: string;
  sourceLanguage: string;
  translate: boolean;
  translationDevice?: "cpu" | "dml" | "vulkan";
  translationModel?: "standard" | "compact" | "light" | "advanced";
  translationPriority?: "shared" | "maximum";
  liveProfile?: "fast" | "balanced" | "throughput";
  fileProfile?: "fast" | "balanced" | "context";
  fileLanguage?: "selected" | "auto";
  fileTargetLanguage?: "es" | "en";
  targetLanguage: "es" | "en";
  display: ContentSelection;
  save: ContentSelection | "none";
  exportContent: ContentSelection;
  fontSize: number;
  opacity: number;
  overlayWidth?: number;
  overlayHeight?: number;
  subtitleStyle?: SubtitleStyle;
}
export const defaultSettings: TranscriptorSettings = {
  source: "system",
  deviceId: "",
  pid: 0,
  includeMicrophone: false,
  microphoneDeviceId: "",
  sourceLanguage: "es-ES",
  languageMode: "stable",
  translate: false,
  translationDevice: "dml",
  translationModel: "standard",
  translationPriority: "shared",
  targetLanguage: "en",
  display: "original",
  save: "original",
  exportContent: "original",
  fontSize: 26,
  opacity: 0.4,
  subtitleStyle: { ...defaultSubtitleStyle },
};
export function validateSettings(value: unknown): TranscriptorSettings {
  const s = value as TranscriptorSettings;
  if (
    s?.fileLanguage !== undefined &&
    !["selected", "auto"].includes(s.fileLanguage)
  )
    throw new Error("Idioma de archivos inválido");
  if (
    s?.fileTargetLanguage !== undefined &&
    !["es", "en"].includes(s.fileTargetLanguage)
  )
    throw new Error("Destino de archivos inválido");
  if (
    !s ||
    !["mic", "system", "process"].includes(s.source) ||
    typeof s.deviceId !== "string" ||
    !Number.isSafeInteger(s.pid) ||
    s.pid < 0 ||
    ![
      "auto",
      "es-ES",
      "es-US",
      "en-US",
      "en-GB",
      "fr-FR",
      "de-DE",
      "pt-BR",
      "it-IT",
      "ja-JP",
      "ko-KR",
    ].includes(s.sourceLanguage) ||
    typeof s.translate !== "boolean" ||
    !["es", "en"].includes(s.targetLanguage) ||
    !["original", "translation", "both"].includes(s.display) ||
    !["none", "original", "translation", "both"].includes(s.save) ||
    !["original", "translation", "both"].includes(s.exportContent) ||
    !Number.isFinite(s.fontSize) ||
    s.fontSize < 14 ||
    s.fontSize > 64 ||
    !Number.isFinite(s.opacity) ||
    s.opacity < 0 ||
    s.opacity > 1
  )
    throw new Error("Configuración inválida");
  for (const mode of [s.languageMode, s.microphoneLanguageMode])
    if (mode !== undefined && !["fixed", "stable", "continuous"].includes(mode))
      throw new Error("Modo de idioma inválido");
  if (
    s.microphoneEnabled !== undefined &&
    typeof s.microphoneEnabled !== "boolean"
  )
    throw new Error("Estado de micrófono inválido");
  if (s.capturePaused !== undefined && typeof s.capturePaused !== "boolean")
    throw new Error("Pausa inválida");
  if (
    s.microphoneLanguage !== undefined &&
    ![
      "es-ES",
      "en-US",
      "auto",
      "fr-FR",
      "de-DE",
      "pt-BR",
      "it-IT",
      "ja-JP",
      "ko-KR",
    ].includes(s.microphoneLanguage)
  )
    throw new Error("Idioma de micrófono inválido");
  if (
    (s.includeMicrophone !== undefined &&
      typeof s.includeMicrophone !== "boolean") ||
    (s.microphoneDeviceId !== undefined &&
      typeof s.microphoneDeviceId !== "string") ||
    (s.source === "mic" && s.includeMicrophone)
  )
    throw new Error("Configuración de micrófono inválida");
  if (
    s.translate &&
    (s.languageMode ?? "fixed") === "fixed" &&
    s.sourceLanguage !== "auto" &&
    !["es", "en"].includes(s.sourceLanguage.slice(0, 2))
  )
    throw new Error(
      "Para traducir, selecciona español o inglés como idioma de origen",
    );
  if (
    s.translationDevice !== undefined &&
    !["cpu", "dml", "vulkan"].includes(s.translationDevice)
  )
    throw new Error("Dispositivo de traducción inválido");
  if (
    (s.overlayWidth !== undefined &&
      (!Number.isInteger(s.overlayWidth) ||
        s.overlayWidth < 420 ||
        s.overlayWidth > 2560)) ||
    (s.overlayHeight !== undefined &&
      (!Number.isInteger(s.overlayHeight) ||
        s.overlayHeight < 90 ||
        s.overlayHeight > 1440))
  )
    throw new Error("Tamaño del overlay inválido");
  if (
    s.translationModel !== undefined &&
    !["standard", "compact", "light", "advanced"].includes(s.translationModel)
  )
    throw new Error("Modelo de traducción inválido");
  if (s.translationModel === "compact" && s.translationDevice !== "cpu")
    throw new Error("El modelo compacto requiere CPU");
  if (
    s.translationPriority !== undefined &&
    !["shared", "maximum"].includes(s.translationPriority)
  )
    throw new Error("Prioridad inválida");
  if (
    s.liveProfile !== undefined &&
    !["fast", "balanced", "throughput"].includes(s.liveProfile)
  )
    throw new Error("Perfil directo inválido");
  if (
    s.fileProfile !== undefined &&
    !["fast", "balanced", "context"].includes(s.fileProfile)
  )
    throw new Error("Perfil archivos inválido");
  if (s.translationModel === "light" && s.translationDevice !== "dml")
    throw new Error("El modelo ligero FP16 requiere GPU");
  if (
    (s.translationModel === "advanced") !==
    (s.translationDevice === "vulkan")
  )
    throw new Error("La traducción avanzada requiere Vulkan GPU");
  const style = { ...defaultSubtitleStyle, ...s.subtitleStyle };
  if (
    ![style.originalColor, style.translationColor, style.backgroundColor].every(
      (color) => /^#[a-fA-F0-9]{6}$/.test(color),
    ) ||
    !["sans", "serif", "mono"].includes(style.fontFamily) ||
    ![400, 500, 600, 700].includes(style.fontWeight) ||
    !["left", "center", "right"].includes(style.textAlign) ||
    typeof style.outline !== "boolean"
  )
    throw new Error("Estilo de subtítulos inválido");
  return {
    ...s,
    translationDevice: s.translationDevice ?? "dml",
    subtitleStyle: style,
  };
}
export interface TranscriptItem {
  inputId?: string;
  configurationVersion?: number;
  id: string;
  sessionId: string;
  source: string;
  sourceName?: string;
  start: number;
  end: number;
  text: string;
  translation?: string;
  translationPreview?: string;
  final: boolean;
  language: string;
  targetLanguage?: string;
  translationStatus: "off" | "pending" | "ready" | "error";
  translationError?: string;
  updatedAt?: number;
}
export interface FileJob {
  detectedLanguage?: string;
  id: string;
  path: string;
  name: string;
  status:
    | "pending"
    | "decoding"
    | "transcribing"
    | "translating"
    | "completed"
    | "error"
    | "cancelled";
  progress: number;
  sessionId?: string;
  error?: string;
  notice?: string;
  segments: number;
}
export interface AudioSources {
  devices: {
    id: string;
    name: string;
    kind: "mic" | "system";
    isDefault?: boolean;
  }[];
  processes: { pid: number; name: string }[];
}
export interface WorkspaceState {
  liveInputs?: Record<
    string,
    {
      status: "connecting" | "reconfiguring" | "listening" | "off" | "error";
      error?: string;
    }
  >;
  liveLanguages?: Record<string, LiveLanguageState>;
  translationRuntime?: {
    status: "off" | "waiting" | "loading" | "ready" | "error";
    error?: string;
  };
  backfillActive?: boolean;
  settings: TranscriptorSettings;
  components: ComponentStatus[];
  jobs: FileJob[];
  status:
    | "idle"
    | "preparing"
    | "listening"
    | "paused"
    | "testing"
    | "stopping"
    | "processing"
    | "error";
  sessionId?: string;
  mode: WorkspaceMode;
  error?: string;
  gpu?: string;
  level: number;
  inputLevels?: Record<string, number>;
  inputs?: { source: string; name: string }[];
}
export interface WorkspaceSnapshot {
  revision?: number;
  state: WorkspaceState;
  segments: TranscriptItem[];
}
export type WorkspaceEvent = (
  | { type: "state"; state: WorkspaceState }
  | { type: "segment"; segment: TranscriptItem }
  | { type: "reset" }
  | { type: "level"; level: number; inputLevels?: Record<string, number> }
) & { revision?: number };
export interface RetryTranslationsResult {
  total: number;
  succeeded: number;
  failed: number;
  message: string;
}
export interface ExportRequest {
  sessionId?: string;
  format: "txt" | "srt" | "vtt" | "json";
  content: ContentSelection;
}
export interface WorkspaceAPI {
  translatePrevious(): Promise<void>;
  reconnectInput(id: "output" | "mic"): Promise<void>;
  testAudio(source?: "all" | "mic"): Promise<void>;
  clear(): Promise<void>;
  snapshot(): Promise<WorkspaceSnapshot>;
  settings(settings: TranscriptorSettings): Promise<void>;
  sources(): Promise<AudioSources>;
  gpuHelp(): Promise<void>;
  translationLicense(): Promise<void>;
  install(id: string): Promise<void>;
  cancelInstall(id: string): Promise<void>;
  removeComponent(id: string): Promise<void>;
  start(mode: WorkspaceMode): Promise<void>;
  stop(): Promise<void>;
  selectFiles(): Promise<string[]>;
  addFiles(paths: string[]): Promise<void>;
  filePaths(files: File[]): string[];
  runFiles(): Promise<void>;
  cancelJob(id: string): Promise<void>;
  retryJob(id: string): Promise<void>;
  removeJob(id: string): Promise<void>;
  export(request: ExportRequest): Promise<string | undefined>;
  history(
    query?: string,
    options?: { offset?: number; limit?: number; from?: number; to?: number },
  ): Promise<
    { id: string; title: string; createdAt: number; durationSeconds: number }[]
  >;
  openSession(id: string): Promise<TranscriptItem[]>;
  deleteSession(id: string): Promise<void>;
  retryTranslations(sessionId?: string): Promise<RetryTranslationsResult>;
  onEvent(callback: (event: WorkspaceEvent) => void): () => void;
}
