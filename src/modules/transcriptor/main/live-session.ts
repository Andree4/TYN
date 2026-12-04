import type {
  AudioSources,
  LanguageMode,
  LiveLanguageState,
  TranscriptorSettings,
  WorkspaceState,
} from "../shared/workspace";
import { NativeEngine, type NativeEvent } from "./engine/native-engine";
import { LiveLanguageTracker } from "./live-language";
type Slot = "output" | "mic";
type Input = {
  id: Slot;
  source: "off" | "mic" | "system" | "process";
  device: string;
  pid: number;
  language: string;
  mode: LanguageMode;
  version: number;
  name: string;
  signature: string;
};
export class LiveSession {
  private revision = 0;
  private ready = false;
  private closed = false;
  private origin = 0;
  private desired: TranscriptorSettings;
  private catalog: AudioSources;
  private versions = new Map<number, TranscriptorSettings>();
  private inputs = new Map<Slot, Input>();
  private trackers = new Map<Slot, LiveLanguageTracker>();
  private speech = new Map<Slot, number>();
  private gates = new Map<Slot, number>();
  private states: NonNullable<WorkspaceState["liveInputs"]> = {};
  private writes = Promise.resolve();
  constructor(
    private engine: NativeEngine,
    settings: TranscriptorSettings,
    catalog: AudioSources,
    private audio: (
      settings: TranscriptorSettings,
      event: NativeEvent,
      input: { source: string; name: string; offset: number },
    ) => void,
    private runtime: (
      patch: Pick<WorkspaceState, "inputs" | "liveInputs" | "liveLanguages">,
    ) => void,
  ) {
    this.desired = structuredClone(settings);
    this.catalog = {
      devices: catalog.devices ?? [],
      processes: catalog.processes ?? [],
    };
    this.rebuild(settings, undefined);
  }
  private mode(settings: TranscriptorSettings, id: Slot): LanguageMode {
    return (
      (id === "mic" ? settings.microphoneLanguageMode : undefined) ??
      settings.languageMode ??
      (settings.sourceLanguage === "auto" ? "stable" : "fixed")
    );
  }
  private rebuild(settings: TranscriptorSettings, force: Slot | undefined) {
    const version = ++this.revision;
    this.versions.set(version, structuredClone(settings));
    for (const id of ["output", "mic"] as const) {
      const old = this.inputs.get(id);
      const enabled =
        !settings.capturePaused &&
        (id === "output"
          ? settings.source !== "mic"
          : settings.source === "mic"
            ? settings.microphoneEnabled !== false
            : !!settings.includeMicrophone);
      const source = id === "output" ? settings.source : "mic";
      const device =
        id === "output" || settings.source === "mic"
          ? settings.deviceId
          : (settings.microphoneDeviceId ?? "");
      const mode = this.mode(settings, id),
        fixed =
          id === "mic"
            ? (settings.microphoneLanguage ?? settings.sourceLanguage)
            : settings.sourceLanguage;
      const language = mode === "fixed" && fixed !== "auto" ? fixed : "auto";
      const pid = id === "output" ? settings.pid : 0;
      const name =
        id === "output" && source === "process"
          ? (this.catalog.processes.find((p) => p.pid === pid)?.name ??
            "Aplicación seleccionada")
          : (this.catalog.devices.find((d) => d.id === device)?.name ??
            this.catalog.devices.find(
              (d) =>
                d.kind === (id === "mic" ? "mic" : "system") && d.isDefault,
            )?.name ??
            (id === "mic"
              ? "Micrófono predeterminado"
              : "Salida predeterminada"));
      const signature = JSON.stringify([
        enabled,
        source,
        device,
        pid,
        language,
        mode,
        settings.translate,
        settings.targetLanguage,
      ]);
      if (old?.signature === signature && force !== id) continue;
      const physicalChanged =
        !old ||
        old.source !== (enabled ? source : "off") ||
        old.device !== device ||
        old.pid !== pid;
      const languageChanged =
        !old || old.mode !== mode || old.language !== language;
      if (physicalChanged || languageChanged || force === id) {
        this.trackers.set(
          id,
          new LiveLanguageTracker(
            mode,
            fixed,
            physicalChanged ? 0 : (this.speech.get(id) ?? 0),
          ),
        );
        if(physicalChanged)this.gates.set(id, version);
      }
      this.inputs.set(id, {
        id,
        source: enabled ? (source as Input["source"]) : "off",
        device,
        pid,
        language,
        mode,
        version,
        name,
        signature,
      });
      this.states[id] = {
        status: enabled
          ? physicalChanged
            ? "connecting"
            : "reconfiguring"
          : "reconfiguring",
      };
    }
    if (![...this.inputs.values()].some((input) => input.version === version))
      this.versions.delete(version);
    const activeVersions = new Set(
      [...this.inputs.values()].map((input) => input.version),
    );
    while (this.versions.size > 256) {
      const key = [...this.versions.keys()].find(
        (key) => !activeVersions.has(key),
      );
      if (key === undefined) break;
      this.versions.delete(key);
    }
    this.desired = structuredClone(settings);
    this.publish();
  }
  private publish() {
    const languages: Record<string, LiveLanguageState> = {};
    for (const [id, tracker] of this.trackers) languages[id] = tracker.state();
    this.runtime({
      inputs: [...this.inputs.values()]
        .filter((i) => i.source !== "off")
        .map((i) => ({
          source: i.source,
          name: i.id === "mic" ? "Mi micrófono · " + i.name : i.name,
        })),
      liveInputs: structuredClone(this.states),
      liveLanguages: languages,
    });
  }
  private fields(input: Input): string[] {
    const locked = this.trackers.get(input.id)?.state();
    const language =
      input.mode === "stable" && locked?.status === "stable"
        ? locked.language!
        : input.language;
    return [
      "input",
      input.id,
      input.source,
      Buffer.from(input.device, "utf8").toString("hex"),
      String(input.pid),
      language,
      input.mode,
      String(input.version),
    ];
  }
  private send(inputs: Input[]): Promise<void> {
    const task = this.writes
      .catch(() => {})
      .then(async () => {
        if (!this.ready || this.closed) return;
        for (const input of inputs)
          await this.engine.command(this.fields(input));
      });
    this.writes = task;
    return task;
  }
  async configure(
    settings: TranscriptorSettings,
    catalog: AudioSources,
    force?: Slot,
  ): Promise<void> {
    const before = new Map(
      [...this.inputs].map(([id, input]) => [id, input.version]),
    );
    this.catalog = {
      devices: catalog.devices ?? [],
      processes: catalog.processes ?? [],
    };
    this.rebuild(settings, force);
    await this.send(
      [...this.inputs.values()].filter(
        (input) => before.get(input.id) !== input.version,
      ),
    );
  }
  async retry(id: Slot) {
    await this.configure(this.desired, this.catalog, id);
  }
  run(args: string[]): Promise<void> {
    const started = Date.now();
    return this.engine
      .run([...args, "--dynamic", "1"], (event) => {
        if (event.type === "ready") {
          this.origin = (Date.now() - started) / 1000;
          this.ready = true;
          void this.send([...this.inputs.values()]).catch((error) =>
            this.controlError(error),
          );
          return;
        }
        if (event.type === "control-error") {
          this.controlError(event.error ?? "No se pudo cambiar la entrada");
          return;
        }
        const id = event.inputId as Slot | undefined;
        const active = [...this.inputs.values()].filter(
          (i) => i.source !== "off",
        );
        const slot =
          id ??
          active.find((i) => i.source === event.source)?.id ??
          (!event.source && active.length === 1 ? active[0].id : undefined);
        if (!slot) return;
        const input = this.inputs.get(slot)!;
        const version = event.configurationVersion ?? input.version;
        if (event.type === "input-state") {
          if (version !== input.version) return;
          this.states[slot] = {
            status: event.status ?? "error",
            error: event.error || undefined,
          };
          this.publish();
          return;
        }
        if (input.source === "off" || version < (this.gates.get(slot) ?? 0))
          return;
        const policy = this.versions.get(version);
        if (!policy) return;
        if (event.type === "listening") {
          this.states[slot] = { status: "listening" };
          this.publish();
        }
      if (event.type === "segment" && version===input.version) {
          this.speech.set(
            slot,
            event.speechSeconds ?? this.speech.get(slot) ?? 0,
          );
          const tracker = this.trackers.get(slot)!;
          const changed = tracker.observe(
            event.language ?? "",
            event.speechSeconds ?? event.endTime ?? 0,
            event.text ?? "",
            !event.isPartial,
          );
          this.publish();
          if (changed && input.mode === "stable")
            void this.send([input]).catch((error) => this.controlError(error));
        }
      const mode=this.mode(policy,slot);
      const inputPolicy={...policy,languageMode:mode,sourceLanguage:mode==="fixed"?(slot==="mic"?policy.microphoneLanguage??policy.sourceLanguage:policy.sourceLanguage):"auto"};
      this.audio(inputPolicy, event, {
          source: event.source ?? input.source,
          name: slot === "mic" ? "Mi micrófono · " + input.name : input.name,
          offset: event.inputId ? this.origin : 0,
        });
      })
      .finally(() => {
        this.closed = true;
      });
  }
  private controlError(error: unknown) {
    this.states.output = { status: "error", error: String(error) };
    this.publish();
  }
}
