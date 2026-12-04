import { app, dialog } from "electron";
import { join, basename } from "node:path";
import { mkdir, readFile, writeFile, rename, rm, stat } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import type { ModuleContext } from "../../../platform/contracts/module";
import { ComponentManager } from "../../../platform/main/components/component-manager";
import { components } from "./components/assets";
import {
  command,
  NativeEngine,
  type NativeEvent,
} from "./engine/native-engine";
import { Translator } from "./translation/translator";
import { IncrementalTranslation } from "./translation/incremental";
import {
  TranslationWorkQueue,
  TranslationCancelled,
} from "./translation/work-queue";
import { LiveSession } from "./live-session";
import { DatabaseService } from "./database/database.service";
import {
  exportToSrt,
  exportToVtt,
  exportToTxt,
  exportToJson,
} from "./database/format-exporters";
import {
  defaultSettings,
  validateSettings,
  speakerForSource,
  type WorkspaceState,
  type TranscriptItem,
  type WorkspaceMode,
  type WorkspaceEvent,
  type TranscriptorSettings,
  type ExportRequest,
  type FileJob,
  type AudioSources,
} from "../shared/workspace";
import { OverlayWindowManager } from "./windows/overlay-window";
import { ActivityLog } from "./activity-log";
import type { RetryTranslationsResult } from "../shared/workspace";

export class TranscriptorController {
  readonly overlay: OverlayWindowManager;
  readonly components: ComponentManager;
  private db: DatabaseService;
  private engine: NativeEngine;
  private lastLivePreview = 0;
  private pendingPreview?: TranscriptItem;
  private previewTimer?: ReturnType<typeof setTimeout>;
  private lastPreviewKey = "";
  private levels = new Map<string, number>();
  private audioTesting = false;
  private translator = new Translator((timing) =>
    this.journal.write("translation.timing", { ...timing }),
  );
  private live?: LiveSession;
  private itemPolicies = new Map<string, TranscriptorSettings>();
  private incrementals = new Map<string, IncrementalTranslation>();
  private translationKey = "";
  private translationResourceKey = "";
  private workQueue = new TranslationWorkQueue(async () => {
    this.translationKey = "";
    this.translationResourceKey = "";
    await this.translator.dispose();
  });
  private backfillTask?: Promise<void>;
  private key(settings: TranscriptorSettings, profile: "live" | "file") {
    return JSON.stringify([
      settings.translationModel,
      settings.translationDevice,
      settings.translationPriority,
      profile === "file" ? settings.fileProfile : settings.liveProfile,
    ]);
  }
  private incrementalFor(item: TranscriptItem) {
    const key = item.id + ":" + item.language + ":" + item.targetLanguage;
    let incremental = this.incrementals.get(key);
    if (!incremental) {
      incremental = new IncrementalTranslation((text, partial) =>
        this.requestTranslation(item, text, partial),
      );
      this.incrementals.set(key, incremental);
    }
    return incremental;
  }
  private requestTranslation(
    item: TranscriptItem,
    text: string,
    partial?: (value: string) => void,
  ): Promise<string> {
    const policy =
      this.itemPolicies.get(item.id) ?? this.policies.get(item.sessionId)!;
    const source = item.language.slice(0, 2),
      target = item.targetLanguage ?? policy.targetLanguage;
    if (source === target) {
      if(this.state.settings.translate&&!this.workQueue.busy&&this.state.translationRuntime?.status!=="loading"){this.state.translationRuntime={status:"ready"};this.publish();}
      partial?.(text);
      return Promise.resolve(text);
    }
    if (!["en", "es"].includes(source))
      return Promise.reject(
        new Error(
          "El original continúa; la traducción local admite español e inglés. Espera la detección o fija el idioma.",
        ),
      );
    if (this.closing || (this.live && this.translationSuppressed))
      return Promise.reject(new TranslationCancelled());
    const settings = {
      ...policy,
      sourceLanguage: source === "en" ? "en-US" : "es-ES",
      targetLanguage: target as "en" | "es",
      translate: true,
    };
    const profile =
      item.source === "file" || item.source === "BATCH" ? "file" : "live";
    return this.workQueue.run(text, async (cancelled) => {
      const resource = this.key(settings, profile),
        key = resource + ":" + source + ":" + target;
      if (this.translationKey !== key || !this.translator.isPrepared) {
        this.state.translationRuntime = { status: "loading" };
        this.publish();
        if (
          settings.translationModel === "advanced" &&
          this.translationResourceKey === resource &&
          this.translator.setDirection?.(
            source as "en" | "es",
            target as "en" | "es",
          )
        )
          this.translationKey = key;
        else await this.prepare(settings, profile, cancelled);
        if (cancelled()) throw new TranslationCancelled();
        this.translationKey = key;
        this.translationResourceKey = resource;
      }
      this.state.translationRuntime = { status: "ready" };
      this.publish();
      return this.translator.translate(text, (value) => {
        if (!cancelled()) partial?.(value);
      });
    });
  }
  private translationTasks = new Set<Promise<void>>();
  private async drainTranslations(): Promise<void> {
    while (this.translationTasks.size)
      await Promise.allSettled([...this.translationTasks]);
    await this.translator.drain();
    await this.workQueue.drain();
  }
  private state: WorkspaceState = {
    settings: { ...defaultSettings },
    components: [],
    jobs: [],
    status: "idle",
    mode: "persistent",
    level: 0,
  };
  private segments = new Map<string, TranscriptItem>();
  private results = new Map<string, TranscriptItem[]>();
  private policies = new Map<string, TranscriptorSettings>();
  private ready: Promise<void>;
  private operation?: Promise<void>;
  private activeJob?: FileJob;
  private decoder?: ReturnType<typeof spawn>;
  private cancelled = false;
  private stopRequested = false;
  private translationSuppressed = false;
  private closing = false;
  private settingsPath: string;
  private settingsWrites: Promise<void> = Promise.resolve();
  private root: string;
  private bin: string;
  private sourceCatalog: AudioSources = { devices: [], processes: [] };
  private revision = 0;
  private journal: ActivityLog;
  constructor(private context: ModuleContext) {
    this.root = join(context.dataRoot, "transcriptor");
    this.overlay = new OverlayWindowManager(undefined, (state) => {
      if (!this.closing) context.broadcast("overlay:state-changed", state);
    });
    this.journal = new ActivityLog(join(this.root, "activity.jsonl"));
    this.journal.write("module.open");
    this.bin = app.isPackaged
      ? join(process.resourcesPath, "transcriptor/bin")
      : join(app.getAppPath(), "resources/transcriptor/bin");
    this.engine = new NativeEngine(join(this.bin, "tyn-transcriptor.exe"));
    this.settingsPath = join(this.root, "settings.json");
    this.overlay.configurePersistence(join(this.root, "overlay-position.json"));
    this.db = new DatabaseService(join(context.dataRoot, "tyn-v2.db"));
    this.components = new ComponentManager(join(this.root, "components"), () =>
      this.publish(),
    );
    for (const definition of components(
      app.isPackaged ? "" : join(app.getAppPath(), "resources/transcriptor"),
    ))
      this.components.register(definition);
    this.ready = this.initialize();
  }
  private async initialize(): Promise<void> {
    await mkdir(this.root, { recursive: true });
    try {
      this.state.settings = validateSettings(
        JSON.parse(await readFile(this.settingsPath, "utf8")),
      );
    } catch {}
    this.overlay.resize(
      this.state.settings.overlayWidth ?? 760,
      this.state.settings.overlayHeight ?? 220,
    );
    await this.components.inspect();
    if (this.closing) return;
    try {
      const doctor = JSON.parse(
        await command(join(this.bin, "nemo-speech.exe"), ["--json", "doctor"]),
      );
      this.state.gpu = JSON.stringify(doctor);
    } catch (error) {
      this.state.error = `No se pudo comprobar la GPU: ${String(error)}`;
    }
    this.publish();
  }
  private event(event: WorkspaceEvent): void {
    if (!this.closing)
      this.context.broadcast("transcriptor:workspace-event", {
        ...event,
        revision: ++this.revision,
      });
  }
  private publish(): void {
    this.state.components = this.components?.list() ?? [];
    this.event({ type: "state", state: structuredClone(this.state) });
  }
  private fail(error: unknown): void {
    this.journal.write("operation.error", { error: String(error) });
    this.state.status = "error";
    this.state.error = String(error);
    this.state.level = 0;
    this.publish();
  }
  async snapshot() {
    await this.ready;
    return {
      revision: this.revision,
      state: structuredClone(this.state),
      segments: [...this.segments.values()],
    };
  }
  async settings(value: unknown): Promise<void> {
    await this.ready;
    const next = validateSettings(value);
    const task = this.settingsWrites
      .catch(() => {})
      .then(async () => {
        const previous = this.state.settings;
        const liveOperation =
          !!this.operation &&
          !this.activeJob &&
          !this.audioTesting &&
          (this.state.mode === "ghost" || this.state.mode === "persistent");
        const safelyPaused =
          previous.capturePaused &&
          Object.values(this.state.liveInputs ?? {}).length > 0 &&
          Object.values(this.state.liveInputs ?? {}).every(
            (input) => input.status === "off" || input.status === "error",
          );
        const locked = liveOperation
          ? [
              "liveProfile",
              "fileProfile",
              "save",
              ...(safelyPaused
                ? []
                : [
                    "translationDevice",
                    "translationModel",
                    "translationPriority",
                  ]),
            ]
          : [
              "source",
              "deviceId",
              "pid",
              "sourceLanguage",
              "translate",
              "targetLanguage",
              "translationDevice",
              "translationModel",
              "translationPriority",
              "liveProfile",
              "fileProfile",
              "save",
              "includeMicrophone",
              "microphoneDeviceId",
              "microphoneEnabled",
              "capturePaused",
              "languageMode",
              "microphoneLanguageMode",
              "microphoneLanguage",
            ];
        if (
          this.operation &&
          locked.some((key) => (next as any)[key] !== (previous as any)[key])
        )
          throw new Error(
            liveOperation
              ? "Pausa la sesión para cambiar modelo, dispositivo de inferencia, rendimiento o guardado"
              : "Detén la operación antes de cambiar estas entradas",
          );
        await writeFile(
          this.settingsPath + ".tmp",
          JSON.stringify({ ...next, capturePaused: false }),
        );
        await rename(this.settingsPath + ".tmp", this.settingsPath);
        if (liveOperation) {
          this.state.settings = next;
          const modelChanged =
            next.translationModel !== previous.translationModel ||
            next.translationDevice !== previous.translationDevice ||
            next.translationPriority !== previous.translationPriority;
          if (modelChanged) {
            void this.workQueue.pause().catch(() => {});
            this.state.translationRuntime = {
              status: next.translate ? "waiting" : "off",
            };
          }
          if (previous.translate && !next.translate) {
            this.translationSuppressed = true;
            this.pendingPreview = undefined;
            clearTimeout(this.previewTimer);
            this.previewTimer = undefined;
            this.state.translationRuntime = { status: "off" };
            void this.workQueue.pause().catch(() => {});
            for (const item of this.segments.values())
              if (item.translationStatus === "pending") {
                item.translationStatus = "off";
                item.translationError = undefined;
                this.event({ type: "segment", segment: { ...item } });
              }
          } else if (!previous.translate && next.translate) {
            this.translationSuppressed = false;
            this.state.translationRuntime = { status: "waiting" };
          }
          const micBefore =
            previous.source === "mic"
              ? previous.microphoneEnabled !== false
              : !!previous.includeMicrophone;
          const micAfter =
            next.source === "mic"
              ? next.microphoneEnabled !== false
              : !!next.includeMicrophone;
          const outputChanged=previous.source!==next.source||previous.deviceId!==next.deviceId||previous.pid!==next.pid;
          const micChanged=previous.microphoneDeviceId!==next.microphoneDeviceId||(previous.source==="mic"&&previous.deviceId!==next.deviceId);
          for (const item of this.segments.values())
            if (
              !item.final &&
              ((micBefore && !micAfter && item.source === "mic") ||
                (outputChanged&&item.source!=="mic") || (micChanged&&item.source==="mic") ||
                (!previous.capturePaused && next.capturePaused))
            ) {
              item.final = true;
              this.persist(item);
              if (this.itemPolicies.get(item.id)?.translate && next.translate)
                void this.translate(item);
              this.event({ type: "segment", segment: { ...item } });
            }
          await this.live?.configure(next, this.sourceCatalog);
        }
        if (!this.operation) this.translationSuppressed = !next.translate;
        if (
          next.overlayWidth !== previous.overlayWidth ||
          next.overlayHeight !== previous.overlayHeight
        )
          this.overlay.resize(
            next.overlayWidth ?? 760,
            next.overlayHeight ?? 220,
          );
        this.state.settings = next;
        this.publish();
      });
    this.settingsWrites = task;
    await task;
  }

  async sources(): Promise<AudioSources> {
    await this.ready;
    const catalog = JSON.parse(
      (
        await command(join(this.bin, "tyn-transcriptor.exe"), ["--sources"])
      ).trim(),
    );
    this.sourceCatalog = {
      devices: catalog.devices ?? [],
      processes: catalog.processes ?? [],
    };
    return this.sourceCatalog;
  }
  async clear(): Promise<void> {
    await this.ready;
    if (this.operation)
      throw new Error("Detén la sesión antes de limpiar la transcripción");
    await this.drainTranslations();
    clearTimeout(this.previewTimer);
    this.previewTimer = undefined;
    this.pendingPreview = undefined;
    this.incrementals.clear();
    this.segments.clear();
    this.state.sessionId = undefined;
    this.state.error = undefined;
    this.state.status = "idle";
    this.state.level = 0;
    this.event({ type: "reset" });
    this.publish();
  }
  async install(id: string): Promise<void> {
    await this.ready;
    if (this.operation && (!this.live || id === "asr"))
      throw new Error("Detén la sesión antes de preparar componentes");
    void this.components.install(id).catch(() => {});
  }
  async removeComponent(id: string): Promise<void> {
    await this.ready;
    if (this.operation)
      throw new Error("Detén la sesión antes de eliminar componentes");
    await this.translator.dispose();
    await this.components.remove(id);
  }
  private async prepare(
    selected?: TranscriptorSettings,
    profile: "live" | "file" = "live",
    cancelled: () => boolean = () => false,
  ): Promise<TranscriptorSettings> {
    await this.ready;
    if (!selected) await this.settingsWrites;
    const settings = validateSettings(selected ?? this.state.settings);
    await this.translator.dispose();
    this.translationKey = "";
    this.translationResourceKey = "";
    if (!this.components.ready("asr"))
      throw new Error("Descarga el reconocimiento GPU en Preparación");
    const doctor = JSON.parse(
      await command(join(this.bin, "nemo-speech.exe"), ["--json", "doctor"]),
    );
    if (
      !doctor.accelerator_available ||
      !doctor.features?.backend_vulkan ||
      !doctor.driver_runtime_compatible
    )
      throw new Error(
        "Vulkan no encuentra una GPU disponible. Actualiza el controlador NVIDIA desde su instalador oficial.",
      );
    this.state.gpu = JSON.stringify(doctor);
    if (cancelled()) throw new TranslationCancelled();
    if (settings.translate) {
      const direction = `${settings.sourceLanguage.slice(0, 2)}-${settings.targetLanguage}`;
      if (
        !this.components.ready(
          settings.translationModel === "advanced"
            ? "translation-advanced"
            : settings.translationModel === "compact"
              ? "translation-compact"
              : settings.translationModel === "light"
                ? "translation-light"
                : "translation",
        )
      )
        throw new Error(
          "Descarga el par de traducción seleccionado en Preparación",
        );
      if (settings.translationModel === "advanced") {
        const gpu = doctor.devices?.find(
          (d: { type: string }) => d.type === "gpu",
        );
        if (
          !gpu ||
          !Number.isFinite(gpu.memory_total) ||
          !Number.isFinite(gpu.memory_free) ||
          gpu.memory_total < 5.5 * 1073741824 ||
          gpu.memory_free < (this.live ? 3.2 : 4) * 1073741824
        )
          throw new Error(
            "GPU avanzada necesita una GPU de 6 GB y unos 4 GB de VRAM libres antes de cargar ambos modelos. Cierra otra aplicación GPU o elige un modelo ligero.",
          );
        await this.translator.prepareNative(
          join(this.bin, "tyn-owned-process.exe"),
          join(this.bin, "translation-advanced/llama-server.exe"),
          this.components.path("translation-advanced/translategemma.gguf"),
          settings.sourceLanguage.slice(0, 2) as "en" | "es",
          settings.targetLanguage,
        );
      } else {
        await this.translator.prepare(
          join(
            app.getAppPath(),
            app.isPackaged
              ? "out/main/translation-worker.mjs"
              : "src/modules/transcriptor/main/translation/worker.mjs",
          ),
          this.components.path(
            `${settings.translationModel === "compact" ? "translation-compact" : settings.translationModel === "light" ? "translation-light" : "translation"}/${direction}`,
          ),
          settings.translationDevice === "cpu" ? "cpu" : "dml",
          settings.translationModel === "compact"
            ? "q8"
            : settings.translationModel === "light"
              ? "fp16"
              : "fp32",
          settings.translationPriority ?? "shared",
          profile === "file"
            ? (settings.fileProfile ?? "context")
            : settings.liveProfile === "throughput"
              ? "context"
              : (settings.liveProfile ?? "balanced"),
        );
      }
    }
    if (settings.translate) {
      this.translationResourceKey = this.key(settings, profile);
      this.translationKey =
        this.translationResourceKey +
        ":" +
        settings.sourceLanguage.slice(0, 2) +
        ":" +
        settings.targetLanguage;
    }
    return settings;
  }
  private session(
    mode: WorkspaceMode,
    settings: TranscriptorSettings,
    title: string,
  ): string {
    if (this.translationSuppressed)
      settings = {
        ...settings,
        translate: false,
        save: this.state.settings.save,
      };
    clearTimeout(this.previewTimer);
    this.previewTimer = undefined;
    this.pendingPreview = undefined;
    this.lastLivePreview = 0;
    this.lastPreviewKey = "";
    this.incrementals.clear();
    const id = randomUUID();
    this.state.sessionId = id;
    this.state.mode = mode;
    this.segments.clear();
    this.event({ type: "reset" });
    this.policies.set(id, { ...settings });
    this.results.set(id, []);
    if (settings.save !== "none")
      this.db.createSession({
        id,
        mode,
        title,
        createdAt: Date.now(),
        engineUsed: "nemotron-3.5-vulkan",
        sourceLanguage: settings.sourceLanguage,
        targetLanguage: settings.translate ? settings.targetLanguage : null,
        metadataJson: JSON.stringify({
          save: settings.save,
          translationDevice: settings.translationDevice,
          translationModel: settings.translationModel,
          translationPriority: settings.translationPriority,
          liveProfile: settings.liveProfile,
          fileProfile: settings.fileProfile,
        }),
      });
    return id;
  }
  private persist(item: TranscriptItem): void {
    const policy =
      this.itemPolicies.get(item.id) ?? this.policies.get(item.sessionId)!;
    if (!item.final || policy.save === "none") return;
    if (policy.save === "translation" && !item.translation) return;
    this.db.saveSegment({
      id: item.id,
      sessionId: item.sessionId,
      speaker: speakerForSource(item.source),
      startTime: item.start,
      endTime: item.end,
      originalText: policy.save === "translation" ? "" : item.text,
      translatedText: policy.save === "original" ? null : item.translation,
      language: item.language,
      targetLanguage: item.targetLanguage ?? null,
      metadataJson: JSON.stringify({
        translate: policy.translate,
        save: policy.save,
        translationDevice: policy.translationDevice,
        translationModel: policy.translationModel,
        translationPriority: policy.translationPriority,
        liveProfile: policy.liveProfile,
        fileProfile: policy.fileProfile,
        inputId: item.inputId,
      }),
      createdAt: Date.now(),
    });
  }
  private receive(
    sessionId: string,
    settings: TranscriptorSettings,
    e: NativeEvent,
    input?: { source: string; name: string; offset: number },
  ): void {
    if (e.type === "listening") {
      if (this.stopRequested) return;
      this.state.status = this.audioTesting ? "testing" : "listening";
      this.publish();
    }
    if (e.type === "level") {
      this.levels.set(input?.source ?? settings.source, e.level ?? 0);
      this.state.level = Math.max(...this.levels.values());
      this.state.inputLevels = Object.fromEntries(this.levels);
      this.event({
        type: "level",
        level: this.state.level,
        inputLevels: this.state.inputLevels,
      });
    }
    if (e.type === "progress" && this.activeJob) {
      this.activeJob.progress = e.progress ?? 0;
      this.publish();
    }
    if (this.audioTesting || e.type !== "segment" || !e.text?.trim()) return;
    const id = `${sessionId}:${input?.source ?? (this.activeJob ? "file" : settings.source)}:${e.id}`;
    const previous = this.segments.get(id);
    if (previous?.final) return;
    const policy = this.itemPolicies.get(id) ?? {
      ...settings,
      save: this.policies.get(sessionId)?.save ?? settings.save,
    };
    this.itemPolicies.set(id, policy);
    const translating = policy.translate && !this.translationSuppressed;
    const item: TranscriptItem = {
      id,
      sessionId,
      source: this.activeJob ? "file" : (input?.source ?? settings.source),
      inputId: e.inputId,
      configurationVersion: e.configurationVersion,
      sourceName:
        previous?.sourceName ??
        (this.activeJob ? "Archivo de audio" : input?.name),
      updatedAt: Date.now(),
      start: (e.startTime ?? 0) + (input?.offset ?? 0),
      end: (e.endTime ?? 0) + (input?.offset ?? 0),
      text: e.text,
      final: !e.isPartial,
      language: e.language || previous?.language || settings.sourceLanguage,
      targetLanguage: translating
        ? policy.targetLanguage
        : previous?.targetLanguage,
      translationStatus: translating ? "pending" : "off",
      translationPreview: previous?.translationPreview,
    };
    this.segments.set(id, item);
    if (item.final && this.activeJob) this.activeJob.segments++;
    this.results.set(sessionId, [...this.segments.values()]);
    this.event({ type: "segment", segment: { ...item } });
    this.persist(item);
    if (item.final && translating) this.translate(item);
    else if (
      translating &&
      !this.activeJob &&
      (!item.inputId ||
        this.state.liveLanguages?.[item.inputId]?.status !== "detecting") &&
      ["fast", "throughput"].includes(settings.liveProfile ?? "balanced")
    )
      this.previewTranslation(item);
  }
  private previewTranslation(item: TranscriptItem): void {
    this.pendingPreview = item;
    this.schedulePreview();
  }
  private schedulePreview(): void {
    if (
      this.closing ||
      this.stopRequested ||
      this.previewTimer ||
      !this.pendingPreview
    )
      return;
    this.previewTimer = setTimeout(
      () => {
        this.previewTimer = undefined;
        if (
          this.closing ||
          this.stopRequested ||
          !this.pendingPreview ||
          this.workQueue.busy
        )
          return;
        const item = this.segments.get(this.pendingPreview.id);
        this.pendingPreview = undefined;
        if (
          !item ||
          item.final ||
          item.text.trim().split(/\s+/u).length < 3 ||
          !this.itemPolicies.get(item.id)?.translate
        )
          return;
        const key = item.id + ":" + item.text;
        if (key === this.lastPreviewKey) return;
        this.lastPreviewKey = key;
        this.lastLivePreview = Date.now();
        const update = (text: string) => {
          const current = this.segments.get(item.id);
          if (
            !current ||
            current.final ||
            this.translationSuppressed ||
            this.closing
          )
            return;
          current.translationPreview = text;
          this.event({ type: "segment", segment: { ...current } });
        };
        void this.incrementalFor(item)
          .run(item.id, item.text, false, update)
          .then(update, () => {})
          .finally(() => this.schedulePreview());
      },
      Math.max(0, 500 - (Date.now() - this.lastLivePreview)),
    );
  }
  private translate(item: TranscriptItem): Promise<void> {
    if (this.pendingPreview?.id === item.id) this.pendingPreview = undefined;
    const policy =
      this.itemPolicies.get(item.id) ?? this.policies.get(item.sessionId)!;
    if (!item.targetLanguage) item.targetLanguage = policy.targetLanguage;
    const epoch = this.workQueue.epoch;
    item.translationStatus = "pending";
    item.translationError = undefined;
    const translate =
      item.source === "file" || item.source === "BATCH"
        ? (text: string, update: (text: string) => void) =>
            this.requestTranslation(item, text, update)
        : (text: string, update: (text: string) => void) =>
            this.incrementalFor(item).run(item.id, text, true, update);
    const task = translate(item.text, (text) => {
      if (epoch !== this.workQueue.epoch) return;
      item.translationPreview = text;
      this.event({ type: "segment", segment: { ...item } });
    })
      .then(
        (text) => {
          if (epoch !== this.workQueue.epoch) {
            item.translationStatus = "off";
            return;
          }
          item.translation = text;
          item.translationPreview = undefined;
          item.translationStatus = "ready";
          this.persist(item);
        },
        (error) => {
          if (
            error instanceof TranslationCancelled ||
            epoch !== this.workQueue.epoch
          ) {
            item.translationStatus = "off";
            return;
          }
          item.translationStatus = "error";
          item.translationError = String(error);
          if (this.state.settings.translate) {
            this.state.translationRuntime = {
              status: "error",
              error: String(error),
            };
            this.publish();
          }
          this.journal.write("translation.error", {
            sessionId: item.sessionId,
            segmentId: item.id,
            error: String(error),
          });
        },
      )
      .finally(() => {
        this.event({ type: "segment", segment: { ...item } });
        this.schedulePreview();
        this.translationTasks.delete(task);
      });
    this.translationTasks.add(task);
    return task;
  }

  private finalizeSession(sessionId: string): void {
    // A terminal engine response must never leave an orphan partial displaying
    // "Traduciendo…" forever. Keep its recognized text and finish it normally.
    const policy = this.policies.get(sessionId)!;
    for (const item of this.results.get(sessionId) ?? []) {
      if (item.final) continue;
      item.final = true;
      if (this.activeJob) this.activeJob.segments++;
      this.persist(item);
      if (
        (this.itemPolicies.get(item.id) ?? policy).translate &&
        !this.translationSuppressed
      )
        void this.translate(item);
      else item.translationStatus = "off";
      this.event({ type: "segment", segment: { ...item } });
      this.journal.write("segment.finalized-at-end", {
        sessionId,
        segmentId: item.id,
      });
    }
  }
  async retryTranslations(
    sessionId = this.state.sessionId,
  ): Promise<RetryTranslationsResult> {
    if (this.operation)
      throw new Error("Detén la sesión para reintentar traducciones");
    if (!sessionId)
      return {
        total: 0,
        succeeded: 0,
        failed: 0,
        message: "Selecciona una sesión para revisar sus traducciones.",
      };
    const items = this.openSession(sessionId).filter(
      (s) => s.final && s.translationStatus === "error",
    );
    if (!items.length) {
      this.journal.write("translation.retry.empty", { sessionId });
      return {
        total: 0,
        succeeded: 0,
        failed: 0,
        message: "No hay traducciones pendientes en esta sesión.",
      };
    }
    if (items.some((item) => !item.text))
      throw new Error(
        "No se puede reintentar: esta sesión no conservó el texto original. Vuelve a procesar el archivo o audio de origen.",
      );
    const policy = this.policies.get(sessionId);
    if (!policy) throw new Error("Configuración de traducción no disponible");
    this.state.status = "preparing";
    this.journal.write("translation.retry.start", {
      sessionId,
      count: items.length,
    });
    this.state.error = undefined;
    this.publish();
    this.operation = (async () => {
      try {
        this.translationSuppressed = false;
        this.state.status = "processing";
        this.publish();
        for (const item of items) this.translate(item);
        await this.drainTranslations();
        this.state.status = "idle";
        this.publish();
      } catch (error) {
        if (this.stopRequested) {
          this.state.status = "idle";
          this.state.error = undefined;
          this.publish();
        } else this.fail(error);
      } finally {
        await this.translator.dispose();
        this.operation = undefined;
      }
    })();
    await this.operation;
    const succeeded = items.filter(
      (item) => item.translationStatus === "ready",
    ).length;
    const failed = items.length - succeeded;
    this.journal.write("translation.retry.complete", {
      sessionId,
      succeeded,
      failed,
    });
    return {
      total: items.length,
      succeeded,
      failed,
      message: failed
        ? `${succeeded} traducciones recuperadas. ${failed} requieren revisión.`
        : `${succeeded} traducciones completadas.`,
    };
  }
  private async captureInputs(
    id: string,
    s: TranscriptorSettings,
    testing = false,
  ): Promise<void> {
    const available = await this.sources();
    if (this.stopRequested || this.closing) return;
    if (
      s.source === "process" &&
      !(available.processes ?? []).some((p) => p.pid === s.pid)
    )
      throw new Error(
        "La aplicación elegida dejó de estar disponible. Actualiza las fuentes y vuelve a seleccionarla.",
      );
    const devices = available.devices ?? [];
    const deviceName = (kind: "mic" | "system", selected: string) =>
      devices.find((d) => d.id === selected)?.name ??
      devices.find((d) => d.kind === kind && d.isDefault)?.name ??
      (kind === "mic"
        ? "Micrófono predeterminado de Windows"
        : "Salida predeterminada de Windows");
    const primaryName =
      s.source === "process"
        ? ((available.processes ?? []).find((p) => p.pid === s.pid)?.name ??
          "Aplicación seleccionada")
        : deviceName(s.source, s.deviceId);
    const inputs = [
      {
        engine: this.engine,
        source: s.source,
        name:
          s.source === "mic" ? `Mi micrófono · ${primaryName}` : primaryName,
        device: s.deviceId,
        pid: s.pid,
        offset: 0,
      },
    ];
    if (s.includeMicrophone && s.source !== "mic")
      inputs.push({
        engine: this.engine,
        source: "mic",
        name: `Mi micrófono · ${deviceName("mic", s.microphoneDeviceId ?? "")}`,
        device: s.microphoneDeviceId ?? "",
        pid: 0,
        offset: 0,
      });
    this.state.inputs = inputs.map(({ source, name }) => ({ source, name }));
    this.levels.clear();
    this.state.inputLevels = {};
    this.publish();
    const started = Date.now();
    const listening = new Set<string>();
    const args = [
      "--model",
      this.components.path("asr/nemotron.gguf"),
      "--language",
      s.sourceLanguage,
      "--context",
      s.liveProfile === "fast"
        ? "3"
        : s.liveProfile === "throughput"
          ? "13"
          : "6",
      "--silence-ms",
      s.liveProfile === "balanced" || !s.liveProfile ? "600" : "350",
      "--source",
      s.source,
      "--device",
      s.deviceId,
      "--pid",
      String(s.pid),
    ];
    if (inputs.length > 1) args.push("--also-mic", s.microphoneDeviceId ?? "");
    if (testing) args.push("--test-audio", "1");
    if (!testing) {
      const mode =
        s.languageMode ?? (s.sourceLanguage === "auto" ? "stable" : "fixed");
      args[args.indexOf("--language") + 1] =
        mode === "fixed" ? s.sourceLanguage : "auto";
      const live = new LiveSession(
        this.engine,
        s,
        available,
        (policy, event, input) => this.receive(id, policy, event, input),
        (patch) => {
          Object.assign(this.state, patch);
          if (!this.stopRequested) {
            const states = Object.values(patch.liveInputs ?? {}).map(
              (value) => value.status,
            );
            this.state.status = states.includes("listening")
              ? "listening"
              : states.some(
                    (value) =>
                      value === "connecting" || value === "reconfiguring",
                  )
                ? "preparing"
                : "paused";
          }
          this.publish();
        },
      );
      this.live = live;
      try {
        await live.run(args);
      } finally {
        this.live = undefined;
      }
      return;
    }
    await this.engine.run(args, (event) => {
      const input =
        inputs.find((i) => i.source === event.source) ??
        (inputs.length === 1 ? inputs[0] : undefined);
      if (!input) {
        if (["segment", "level", "listening"].includes(event.type)) {
          this.state.error =
            "El motor no identificó la fuente de audio; detén y vuelve a iniciar la sesión.";
          this.publish();
        }
        return;
      }
      if (event.type === "listening") {
        input.offset = (Date.now() - started) / 1000;
        listening.add(input.source);
        if (listening.size < inputs.length) return;
      }
      this.receive(id, s, event, input);
    });
  }
  async start(mode: WorkspaceMode): Promise<void> {
    this.journal.write("capture.request", { mode });
    if (!["ghost", "persistent"].includes(mode))
      throw new Error("Modo de captura inválido");
    await this.ready;
    if (this.backfillTask) {
      this.stopRequested = true;
      await this.workQueue.pause();
      await this.backfillTask;
    }
    if (this.operation) throw new Error("Ya hay una operación activa");
    this.stopRequested = false;
    this.translationSuppressed = false;
    this.state.status = "preparing";
    this.state.mode = mode;
    this.state.settings.capturePaused = false;
    this.state.error = undefined;
    this.publish();
    this.operation = (async () => {
      try {
        const selected = this.state.settings;
        if (selected.source === "process") {
          const available = await this.sources();
          if (
            !selected.pid ||
            !(available.processes ?? []).some((p) => p.pid === selected.pid)
          ) {
            throw new Error(
              "La aplicación de audio seleccionada ya no está disponible. Actualiza las fuentes y vuelve a elegirla; los perfiles de rendimiento no cambian el origen de audio.",
            );
          }
        }
        await this.prepare({ ...this.state.settings, translate: false });
        const s = structuredClone(this.state.settings);
        if (this.stopRequested) {
          this.state.status = "idle";
          this.publish();
          return;
        }
        if (s.source === "process" && !s.pid)
          throw new Error("Selecciona una aplicación con audio");
        const id = this.session(
          mode,
          s,
          `Sesión ${new Date().toLocaleString("es")}`,
        );
        this.state.translationRuntime = {
          status: s.translate ? "waiting" : "off",
        };
        await this.captureInputs(id, s);
        this.finalizeSession(id);
        await this.drainTranslations();
        this.state.status = "idle";
        this.state.level = 0;
        this.publish();
      } catch (error) {
        this.fail(error);
      } finally {
        this.operation = undefined;
      }
    })();
  }
  async testAudio(source: "all" | "mic" = "all"): Promise<void> {
    await this.ready;
    if (!["all", "mic"].includes(source))
      throw new Error("Prueba de audio inválida");
    if (this.operation)
      throw new Error("Detén la sesión antes de probar las entradas");
    this.stopRequested = false;
    this.audioTesting = true;
    this.state.status = "testing";
    this.state.error = undefined;
    this.publish();
    this.operation = (async () => {
      try {
        const selected = structuredClone(this.state.settings);
        await this.captureInputs(
          "",
          source === "mic"
            ? {
                ...selected,
                source: "mic",
                deviceId:
                  selected.source === "mic"
                    ? selected.deviceId
                    : (selected.microphoneDeviceId ?? ""),
                pid: 0,
                includeMicrophone: false,
              }
            : selected,
          true,
        );
      } catch (error) {
        this.fail(error);
      } finally {
        this.audioTesting = false;
        this.operation = undefined;
        if (this.state.status !== "error") this.state.status = "idle";
        this.state.level = 0;
        this.state.inputLevels = {};
        this.publish();
      }
    })();
  }
  async reconnectInput(id: "output" | "mic"): Promise<void> {
    if (id !== "output" && id !== "mic") throw new Error("Entrada inválida");
    if (!this.live) throw new Error("Inicia una sesión de directo");
    await this.live.retry(id);
  }
  async translatePrevious(): Promise<void> {
    if (this.backfillTask)
      throw new Error("Ya se están traduciendo los anteriores");
    if (!this.state.settings.translate)
      throw new Error("Activa la traducción primero");
    const id = this.state.sessionId;
    if (!id) throw new Error("No hay una sesión actual");
    const items = [...this.segments.values()]
      .filter((item) => item.final && !!item.text && !item.translation)
      .slice(0, 100);
    if (!items.length) return;
    if (!this.operation) {
      this.stopRequested = false;
      this.translationSuppressed = false;
    }
    this.state.backfillActive = true;
    this.publish();
    this.backfillTask = (async () => {
      try {
        for (const item of items) {
          if (
            this.closing ||
            this.stopRequested ||
            this.translationSuppressed ||
            !this.state.settings.translate
          )
            break;
          const original =
            this.itemPolicies.get(item.id) ?? this.policies.get(id)!;
          const policy = {
            ...this.state.settings,
            save: original.save,
            translate: true,
          };
          this.itemPolicies.set(item.id, policy);
          item.targetLanguage = policy.targetLanguage;
          await this.translate(item);
          if (item.translationStatus === "error") break;
        }
      } finally {
        this.backfillTask = undefined;
        this.state.backfillActive = false;
        this.publish();
      }
    })();
  }
  async stop(): Promise<void> {
    if (!this.operation) return;
    this.stopRequested = true;
    if (this.state.translationRuntime?.status === "loading") {
      this.translationSuppressed = true;
      this.state.translationRuntime = { status: "off" };
      void this.workQueue.pause().catch(() => {});
    }
    if (this.activeJob) {
      await this.cancelJob(this.activeJob.id);
      return;
    }
    const wasPreparing = this.state.status === "preparing";
    this.state.status = "stopping";
    this.publish();
    if (wasPreparing) await this.translator.dispose();
    await this.engine.stop();
    await this.operation;
  }
  async selectFiles(): Promise<string[]> {
    const result = await dialog.showOpenDialog({
      properties: ["openFile", "multiSelections"],
      filters: [
        {
          name: "Audio y vídeo",
          extensions: [
            "wav",
            "mp3",
            "mp4",
            "m4a",
            "flac",
            "ogg",
            "opus",
            "webm",
            "mkv",
            "aac",
            "wma",
          ],
        },
      ],
    });
    return result.canceled ? [] : result.filePaths;
  }
  async addFiles(paths: unknown): Promise<void> {
    this.journal.write("files.add-request");
    if (
      !Array.isArray(paths) ||
      paths.length > 100 ||
      paths.some((p) => typeof p !== "string")
    )
      throw new Error("Lista de archivos inválida");
    for (const path of paths) {
      if (!(await stat(path)).isFile()) throw new Error("Selecciona archivos");
      if (!this.state.jobs.some((j) => j.path === path))
        this.state.jobs.push({
          id: randomUUID(),
          path,
          name: basename(path),
          status: "pending",
          progress: 0,
          segments: 0,
        });
    }
    this.publish();
  }
  async runFiles(): Promise<void> {
    this.journal.write("files.run-request");
    this.translationSuppressed = false;
    await this.ready;
    if (this.backfillTask) {
      this.stopRequested = true;
      await this.workQueue.pause();
      await this.backfillTask;
    }
    if (this.operation) throw new Error("Ya hay una operación activa");
    if (!this.state.jobs.some((j) => j.status === "pending"))
      throw new Error("Añade archivos a la cola");
    this.state.status = "preparing";
    this.state.error = undefined;
    this.publish();
    this.operation = (async () => {
      try {
        const base = structuredClone(this.state.settings);
        const automatic = base.fileLanguage === "auto";
        const s = await this.prepare(
          automatic
            ? {
                ...base,
                sourceLanguage: "auto",
                translate: false,
                save: "original",
                display: "original",
                exportContent: "original",
              }
            : { ...base, save: base.translate ? "both" : "original" },
          "file",
        );
        this.state.mode = "batch_files";
        this.state.status = "processing";
        for (const job of this.state.jobs.filter(
          (j) => j.status === "pending",
        )) {
          if (this.closing) break;
          if (this.translationSuppressed) {
            s.translate = false;
            s.save = this.state.settings.save;
          }
          if (s.translate && !this.translator.isPrepared)
            await this.prepare(s, "file");
          this.activeJob = job;
          this.cancelled = false;
          if (automatic) await this.translator.dispose();
          const temp = join(this.root, `${job.id}.wav`);
          try {
            job.status = "decoding";
            this.journal.write("file.decoding", { jobId: job.id });
            this.publish();
            await this.decode(job.path, temp);
            if (this.cancelled) throw new Error("Cancelado");
            const id = this.session("batch_files", s, job.name);
            job.sessionId = id;
            job.status = "transcribing";
            this.journal.write("file.transcribing", {
              jobId: job.id,
              sessionId: id,
            });
            this.publish();
            await this.engine.run(
              [
                "--model",
                this.components.path("asr/nemotron.gguf"),
                "--language",
                automatic ? "auto" : s.sourceLanguage,
                "--context",
                s.fileProfile === "fast"
                  ? "3"
                  : s.fileProfile === "balanced"
                    ? "6"
                    : "13",
                "--file",
                temp,
              ],
              (e) => this.receive(id, s, e),
            );
            job.status = "translating";
            this.finalizeSession(id);
            this.publish();
            await this.drainTranslations();
            if (automatic && !this.cancelled && this.segments.size) {
              const counts = new Map<string, number>();
              for (const item of this.segments.values()) {
                const lang = item.language.slice(0, 2);
                if (lang && lang !== "au")
                  counts.set(lang, (counts.get(lang) ?? 0) + item.text.length);
              }
              const detected = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
              job.detectedLanguage = detected;
              this.publish();
              if (!base.translate || this.translationSuppressed) {
                const policy = {
                  ...s,
                  sourceLanguage: detected ?? "auto",
                  save: "original" as const,
                };
                this.policies.set(id, policy);
                this.db.updateSessionLanguages(
                  id,
                  policy.sourceLanguage,
                  null,
                  JSON.stringify(policy),
                );
              } else {
                if (!detected || !["es", "en"].includes(detected))
                  throw new Error(
                    "No se pudo detectar español o inglés. El original está guardado; elige el idioma manualmente y reintenta.",
                  );
                const target = base.fileTargetLanguage ?? base.targetLanguage;
                const policy = {
                  ...base,
                  sourceLanguage: detected === "en" ? "en-US" : "es-ES",
                  targetLanguage: target,
                  save: "both" as const,
                };
                // Store a valid policy for retry/export. Same-language files are
                // already in the requested destination and need no model call.
                this.policies.set(
                  id,
                  detected === target
                    ? { ...policy, translate: false }
                    : policy,
                );
                this.db.updateSessionLanguages(
                  id,
                  policy.sourceLanguage,
                  target,
                  JSON.stringify({ ...policy, save: "both" }),
                );
                if (detected !== target) await this.prepare(policy, "file");
                for (const item of this.segments.values()) {
                  this.itemPolicies.set(item.id, policy);
                  item.targetLanguage = target;
                  if (detected === target) {
                    item.translation = item.text;
                    item.translationStatus = "ready";
                    this.persist(item);
                    this.event({ type: "segment", segment: { ...item } });
                  } else this.translate(item);
                }
                await this.drainTranslations();
              }
            }
            if (this.cancelled) throw new Error("Cancelado");
            job.segments = [...this.segments.values()].filter(
              (i) => i.final,
            ).length;
            if (
              [...this.segments.values()].some(
                (i) => i.translationStatus === "error",
              )
            )
              throw new Error(
                "El reconocimiento terminó, pero hay traducciones pendientes. Abre el resultado y reinténtalas.",
              );
            job.status = "completed";
            job.notice =
              job.segments === 0
                ? "No se reconoció voz en este archivo."
                : undefined;
            job.progress = 100;
            this.journal.write("file.completed", {
              jobId: job.id,
              segments: job.segments,
            });
          } catch (error) {
            job.status = this.cancelled ? "cancelled" : "error";
            job.error = String(error);
            this.journal.write("file.failed", {
              jobId: job.id,
              cancelled: this.cancelled,
              error: String(error),
            });
          } finally {
            await rm(temp, { force: true });
            this.activeJob = undefined;
            this.publish();
          }
        }
        this.state.status = "idle";
        this.publish();
      } catch (error) {
        this.fail(error);
      } finally {
        this.operation = undefined;
      }
    })();
  }
  private decode(input: string, output: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const child = spawn(
        join(this.bin, "ffmpeg.exe"),
        [
          "-hide_banner",
          "-nostdin",
          "-v",
          "error",
          "-y",
          "-i",
          input,
          "-vn",
          "-ac",
          "1",
          "-ar",
          "16000",
          "-c:a",
          "pcm_s16le",
          output,
        ],
        { windowsHide: true },
      );
      this.decoder = child;
      let errors = "";
      child.stderr.on("data", (b) => {
        errors = (errors + b).slice(-4000);
      });
      child.once("error", reject);
      child.once("close", (code) => {
        this.decoder = undefined;
        code === 0
          ? resolve()
          : reject(new Error(errors || "Decodificación cancelada"));
      });
    });
  }
  async cancelJob(id: string): Promise<void> {
    const job = this.job(id);
    if (job === this.activeJob) {
      this.cancelled = true;
      this.decoder?.kill();
      this.engine.cancel();
      await this.translator.dispose();
    } else if (job.status === "pending") job.status = "cancelled";
    this.publish();
  }
  private job(id: string): FileJob {
    const job = this.state.jobs.find((j) => j.id === id);
    if (!job) throw new Error("Trabajo desconocido");
    return job;
  }
  async retryJob(id: string): Promise<void> {
    const j = this.job(id);
    if (j === this.activeJob || !["error", "cancelled"].includes(j.status))
      throw new Error("No se puede reintentar este trabajo");
    j.status = "pending";
    j.error = undefined;
    j.notice = undefined;
    j.progress = 0;
    this.publish();
  }
  async removeJob(id: string): Promise<void> {
    if (this.job(id) === this.activeJob)
      throw new Error("Cancela el trabajo primero");
    this.state.jobs = this.state.jobs.filter((j) => j.id !== id);
    this.publish();
  }
  history(
    query = "",
    options: {
      offset?: number;
      limit?: number;
      from?: number;
      to?: number;
    } = {},
  ) {
    if (typeof query !== "string" || query.length > 500)
      throw new Error("Búsqueda inválida");
    const { offset = 0, limit = 21, from = 0, to = 8640000000000000 } = options;
    if (
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 101 ||
      !Number.isFinite(from) ||
      !Number.isFinite(to) ||
      from > to
    )
      throw new Error("Paginación o fechas inválidas");
    return this.db.searchSessions(query, limit, offset, from, to);
  }
  openSession(id: string): TranscriptItem[] {
    const cached = this.results.get(id);
    if (cached) return cached;
    const session = this.db.getSession(id);
    if (!session) throw new Error("La sesión ya no existe");
    let savedPerformance: Partial<TranscriptorSettings> = {};
    let saved: TranscriptorSettings["save"] = session.targetLanguage
      ? "both"
      : "original";
    try {
      const meta = JSON.parse(session.metadataJson ?? "{}");
      const performance = validateSettings({
        ...defaultSettings,
        translationDevice:
          meta.translationDevice ?? defaultSettings.translationDevice,
        translationModel:
          meta.translationModel ?? defaultSettings.translationModel,
        translationPriority: meta.translationPriority,
        liveProfile: meta.liveProfile,
        fileProfile: meta.fileProfile,
      });
      savedPerformance = {
        translationDevice: performance.translationDevice,
        translationModel: performance.translationModel,
        translationPriority: performance.translationPriority,
        liveProfile: performance.liveProfile,
        fileProfile: performance.fileProfile,
      };
      if (["none", "original", "translation", "both"].includes(meta.save))
        saved = meta.save;
    } catch {}
    const policy = {
      ...defaultSettings,
      ...savedPerformance,
      sourceLanguage: session.sourceLanguage ?? "auto",
      translate: !!session.targetLanguage,
      targetLanguage: (session.targetLanguage ?? "en") as "es" | "en",
      save: saved,
    };
    this.policies.set(id, policy);
    const items: TranscriptItem[] = this.db.getSessionSegments(id).map((i) => {
      let meta: Partial<TranscriptorSettings> & { inputId?: string } = {};
      try {
        meta = JSON.parse(i.metadataJson ?? "{}");
      } catch {}
      const target = i.metadataJson
        ? (i.targetLanguage ?? undefined)
        : (session.targetLanguage ?? undefined);
      const itemPolicy = {
        ...policy,
        ...meta,
        sourceLanguage: i.language ?? policy.sourceLanguage,
        targetLanguage: (target ?? policy.targetLanguage) as "en" | "es",
        translate: !!target,
      };
      this.itemPolicies.set(i.id, itemPolicy);
      return {
        id: i.id,
        sessionId: id,
        source: i.speaker,
        start: i.startTime,
        end: i.endTime,
        text: i.originalText,
        translation: i.translatedText ?? undefined,
        final: true,
        language: i.language ?? session.sourceLanguage ?? "auto",
        inputId: meta.inputId,
        targetLanguage: target,
        translationStatus: i.translatedText
          ? "ready"
          : target && itemPolicy.save !== "original"
            ? "error"
            : "off",
        translationError:
          !i.translatedText && target && itemPolicy.save !== "original"
            ? "Traducción incompleta; puedes reintentar si se conservó el original."
            : undefined,
      };
    });
    this.results.set(id, items);
    return items;
  }
  deleteSession(id: string): void {
    if (this.operation && id === this.state.sessionId)
      throw new Error("Detén la sesión antes de eliminarla");
    this.db.deleteSession(id);
    this.results.delete(id);
    this.policies.delete(id);
  }
  async export(request: ExportRequest): Promise<string | undefined> {
    if (
      !["txt", "srt", "vtt", "json"].includes(request.format) ||
      !["original", "translation", "both"].includes(request.content)
    )
      throw new Error("Formato inválido");
    const id = request.sessionId ?? this.state.sessionId;
    if (!id) throw new Error("No hay sesión que exportar");
    const items = this.openSession(id)
      .filter((i) => i.final)
      .sort((a, b) => a.start - b.start || a.end - b.end);
    if (!items.length)
      throw new Error("La sesión aún no tiene frases completas");
    if (items.some((i) => request.content !== "original" && !i.translation))
      throw new Error("Faltan traducciones; reintenta antes de exportar");
    if (items.some((i) => request.content !== "translation" && !i.text))
      throw new Error("Esta sesión se guardó sin el original");
    const segments = items.map((i) => ({
      id: i.id,
      sessionId: id,
      speaker: speakerForSource(i.source),
      startTime: i.start,
      endTime: i.end,
      originalText: request.content === "translation" ? i.translation! : i.text,
      translatedText: request.content === "both" ? i.translation : undefined,
      createdAt: Date.now(),
    }));
    const formats = {
      txt: exportToTxt,
      srt: exportToSrt,
      vtt: exportToVtt,
      json: exportToJson,
    };
    const result = await dialog.showSaveDialog({
      defaultPath: `transcripcion_${(() => {
        const date = new Date();
        const pad = (n: number) => String(n).padStart(2, "0");
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
      })()}.${request.format}`,
      filters: [
        { name: request.format.toUpperCase(), extensions: [request.format] },
      ],
    });
    if (result.canceled || !result.filePath) return;
    const content =
      request.format === "json"
        ? JSON.stringify(
            items.map((item) => ({
              id: item.id,
              sessionId: id,
              source: item.source,
              startTime: item.start,
              endTime: item.end,
              language: item.language,
              targetLanguage: item.targetLanguage,
              ...(request.content !== "translation"
                ? { originalText: item.text }
                : {}),
              ...(request.content !== "original"
                ? { translatedText: item.translation }
                : {}),
            })),
            null,
            2,
          )
        : formats[request.format](segments);
    await writeFile(result.filePath, content, "utf8");
    return result.filePath;
  }
  async dispose(): Promise<void> {
    this.closing = true;
    await this.workQueue.pause();
    await this.backfillTask;
    clearTimeout(this.previewTimer);
    this.previewTimer = undefined;
    this.pendingPreview = undefined;
    this.overlay.closeOverlay();
    this.stopRequested = true;
    this.components.dispose();
    this.decoder?.kill();
    if (this.activeJob) this.engine.cancel();
    else await this.engine.stop().catch(() => {});
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      this.operation,
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, 10000);
      }),
    ]);
    clearTimeout(timer);
    await this.translator.dispose();
    await this.operation;
    await this.settingsWrites.catch(() => {});
    this.overlay.getWindow()?.destroy();
    this.db.close();
    this.journal.write("module.closed");
    await this.journal.flush();
  }
}
