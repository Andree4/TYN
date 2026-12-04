import { beforeEach, describe, it, expect, vi } from "vitest";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const fixture = vi.hoisted(() => ({
  event: undefined as undefined | ((e: any) => void),
  finish: undefined as undefined | (() => void),
  saved: [] as any[],
  runs: [] as any[],
  commands: [] as string[][],
  sessions: [] as any[],
  load: undefined as undefined | (() => void),
  translationCalls: [] as string[],
  holdTranslation: false,
  releaseTranslation: undefined as undefined | (() => void),
  exportPath: "",
  exportOptions: undefined as any,
}));
vi.mock("electron", () => ({
  app: { isPackaged: false, getAppPath: () => process.cwd() },
  dialog: {
    showSaveDialog: vi.fn(async (options: any) => {
      fixture.exportOptions = options;
      return { canceled: false, filePath: fixture.exportPath };
    }),
  },
  BrowserWindow: class {},
  screen: {},
}));
vi.mock("../src/platform/main/components/component-manager", () => ({
  ComponentManager: class {
    register() {}
    list() {
      return [];
    }
    inspect() {
      return Promise.resolve();
    }
    ready() {
      return true;
    }
    path(p: string) {
      return p;
    }
    dispose() {}
  },
}));
vi.mock("../src/modules/transcriptor/main/engine/native-engine", () => ({
  command: vi.fn(async () =>
    JSON.stringify({
      accelerator_available: true,
      driver_runtime_compatible: true,
      features: { backend_vulkan: true },
    }),
  ),
  NativeEngine: class {
    private finish?: () => void;
    private callback?: (event: any) => void;
    run(args: string[], callback: (e: any) => void) {
      fixture.event = callback;
      this.callback = callback;
      return new Promise<void>((resolve) => {
        this.finish = resolve;
        fixture.finish = resolve;
        fixture.runs.push({ args, event: callback, finish: resolve });
        queueMicrotask(() => callback({ type: "ready" }));
      });
    }
    async stop() {
      this.finish?.();
    }
    cancel() {
      this.finish?.();
    }
    async command(fields: string[]) {
      fixture.commands.push(fields);
      this.callback?.({
        type: "input-state",
        inputId: fields[1],
        source: fields[2],
        configurationVersion: Number(fields[7]),
        status: fields[2] === "off" ? "off" : "listening",
      });
    }
  },
}));
vi.mock("../src/modules/transcriptor/main/translation/translator", () => ({
  Translator: class {
    get isPrepared() {
      return true;
    }
    get isBusy() {
      return fixture.holdTranslation && !!fixture.releaseTranslation;
    }
    async prepare() {
      if (fixture.load)
        await new Promise<void>((resolve) => {
          fixture.load = resolve;
        });
    }
    translate(text: string) {
      fixture.translationCalls.push(text);
      if (fixture.holdTranslation && fixture.translationCalls.length === 1)
        return new Promise<string>((resolve) => {
          fixture.releaseTranslation = () => {
            fixture.holdTranslation = false;
            resolve("translated " + text);
          };
        });
      return Promise.resolve("translated " + text);
    }
    drain() {
      return Promise.resolve();
    }
    dispose() {
      return Promise.resolve();
    }
  },
}));
vi.mock("../src/modules/transcriptor/main/database/database.service", () => ({
  DatabaseService: class {
    createSession(s: any) {
      fixture.sessions.push(s);
    }
    updateSessionLanguages(
      id: string,
      sourceLanguage: string,
      targetLanguage: string | null,
      metadataJson: string,
    ) {
      Object.assign(
        fixture.sessions.find((s) => s.id === id),
        { sourceLanguage, targetLanguage, metadataJson },
      );
    }
    saveSegment(s: any) {
      fixture.saved.push(s);
    }
    listSessions() {
      return fixture.sessions;
    }
    getSession(id: string) {
      return fixture.sessions.find((s) => s.id === id);
    }
    getSessionSegments(id: string) {
      return fixture.saved.filter((s) => s.sessionId === id);
    }
    deleteSession() {}
    close() {}
  },
}));
import { TranscriptorController } from "../src/modules/transcriptor/main/controller";
async function controller() {
  const dataRoot = await mkdtemp(join(tmpdir(), "tyn-controller-"));
  const broadcast = vi.fn();
  const c = new TranscriptorController({ dataRoot, broadcast });
  await c.snapshot();
  await c.settings({
    ...(await c.snapshot()).state.settings,
    languageMode: "fixed",
  });
  return { c, broadcast };
}
beforeEach(() => {
  fixture.saved = [];
  fixture.runs = [];
  fixture.commands = [];
  fixture.sessions = [];
  fixture.event = undefined;
  fixture.finish = undefined;
  fixture.load = undefined;
  fixture.translationCalls = [];
  fixture.holdTranslation = false;
  fixture.releaseTranslation = undefined;
});
describe("Native workspace orchestration", () => {
  it("changes translation and target in the same session, backfills only on demand, and swaps models after pausing",async()=>{
    const {c}=await controller();await c.settings({...(await c.snapshot()).state.settings,save:"both",translate:false});
    await c.start("persistent");await vi.waitFor(()=>expect(fixture.event).toBeDefined());const session=(await c.snapshot()).state.sessionId;
    fixture.event!({type:"segment",inputId:"output",source:"system",configurationVersion:1,id:"old",text:"Earlier words",language:"es-ES",isPartial:false});
    await c.settings({...(await c.snapshot()).state.settings,translate:true,display:"both",targetLanguage:"en"});
    fixture.event!({type:"segment",inputId:"output",source:"system",configurationVersion:2,id:"new",text:"New words",language:"es-ES",isPartial:false});
    await vi.waitFor(async()=>expect((await c.snapshot()).segments.find(s=>s.id.endsWith(":new"))?.translationStatus).toBe("ready"));
    expect((await c.snapshot()).segments.find(s=>s.id.endsWith(":old"))?.translation).toBeUndefined();
    await c.translatePrevious();await vi.waitFor(async()=>expect((await c.snapshot()).state.backfillActive).toBe(false));
    expect((await c.snapshot()).segments.find(s=>s.id.endsWith(":old"))?.translation).toBe("translated Earlier words");
    await c.settings({...(await c.snapshot()).state.settings,targetLanguage:"es"});
    fixture.event!({type:"segment",inputId:"output",source:"system",configurationVersion:3,id:"spanish",text:"Ya está en español",language:"es-ES",isPartial:false});
    await vi.waitFor(async()=>expect((await c.snapshot()).segments.at(-1)?.translation).toBe("Ya está en español"));
    expect((await c.snapshot()).segments.find(s=>s.id.endsWith(":new"))?.targetLanguage).toBe("en");
    await expect(c.settings({...(await c.snapshot()).state.settings,translationModel:"compact",translationDevice:"cpu"})).rejects.toThrow("Pausa");
    await c.settings({...(await c.snapshot()).state.settings,capturePaused:true});
    await c.settings({...(await c.snapshot()).state.settings,translationModel:"compact",translationDevice:"cpu"});
    await c.settings({...(await c.snapshot()).state.settings,capturePaused:false});
    expect((await c.snapshot()).state.sessionId).toBe(session);expect(fixture.runs).toHaveLength(1);
    await c.stop();await c.dispose();
  });
  it("exports real microphone/output speakers and proposes a timestamped filename", async () => {
    const { c } = await controller();
    await c.settings({
      ...(await c.snapshot()).state.settings,
      includeMicrophone: true,
    });
    await c.start("persistent");
    await vi.waitFor(() => expect(fixture.event).toBeDefined());
    fixture.event!({
      type: "segment",
      source: "mic",
      id: "0",
      text: "My microphone",
      isPartial: false,
      startTime: 0,
      endTime: 1,
    });
    fixture.event!({
      type: "segment",
      source: "system",
      id: "0",
      text: "The meeting",
      isPartial: false,
      startTime: 2,
      endTime: 3,
    });
    await c.stop();
    fixture.exportPath = join(
      await mkdtemp(join(tmpdir(), "tyn-export-")),
      "output.txt",
    );
    await c.export({ format: "txt", content: "original" });
    expect(fixture.exportOptions.defaultPath).toMatch(
      /^transcripcion_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.txt$/,
    );
    const text = await readFile(fixture.exportPath, "utf8");
    expect(text).toContain("TÚ: My microphone");
    expect(text).toContain("SYSTEM: The meeting");
    await c.dispose();
  });
  it("tests both input meters without creating a transcript or saved session", async () => {
    const { c } = await controller();
    await c.settings({
      ...(await c.snapshot()).state.settings,
      includeMicrophone: true,
    });
    await c.testAudio();
    await vi.waitFor(() => expect(fixture.event).toBeDefined());
    expect(fixture.runs[0].args).toContain("--test-audio");
    fixture.event!({ type: "level", source: "mic", level: 0.8 });
    fixture.event!({ type: "level", source: "system", level: 0.2 });
    expect((await c.snapshot()).state.inputLevels).toEqual({
      mic: 0.8,
      system: 0.2,
    });
    fixture.event!({
      type: "segment",
      source: "mic",
      id: "ignored",
      text: "Must not be transcribed",
      isPartial: false,
    });
    expect((await c.snapshot()).segments).toEqual([]);
    expect(fixture.sessions).toEqual([]);
    expect(fixture.saved).toEqual([]);
    await c.stop();
    expect((await c.snapshot()).state.status).toBe("idle");
    await c.settings({
      ...(await c.snapshot()).state.settings,
      source: "process",
      pid: 0,
      microphoneDeviceId: "usb",
    });
    await c.testAudio("mic");
    await vi.waitFor(() => expect(fixture.runs).toHaveLength(2));
    expect(
      fixture.runs[1].args[fixture.runs[1].args.indexOf("--source") + 1],
    ).toBe("mic");
    expect(
      fixture.runs[1].args[fixture.runs[1].args.indexOf("--device") + 1],
    ).toBe("usb");
    expect((await c.snapshot()).state.settings.source).toBe("process");
    await c.stop();
    await c.dispose();
  });
  it("detects each batch file independently, saves results, and skips translation for the target language", async () => {
    const { c } = await controller();
    vi.spyOn(c as any, "decode").mockResolvedValue(undefined);
    await c.settings({
      ...(await c.snapshot()).state.settings,
      translate: true,
      display: "both",
      save: "none",
      fileLanguage: "auto",
      fileTargetLanguage: "es",
    });
    await c.addFiles([
      join(process.cwd(), "labs/transcriptor/samples/en-two-cities.wav"),
      join(process.cwd(), "labs/transcriptor/samples/es-reference.wav"),
    ]);
    await c.runFiles();
    await vi.waitFor(() => expect(fixture.runs).toHaveLength(1));
    expect(fixture.runs[0].args).toContain("auto");
    fixture.runs[0].event({
      type: "segment",
      id: "0",
      text: "Hello",
      language: "en-US",
      isPartial: false,
    });
    fixture.runs[0].finish();
    await vi.waitFor(() => expect(fixture.runs).toHaveLength(2));
    fixture.runs[1].event({
      type: "segment",
      id: "0",
      text: "Hola",
      language: "es-ES",
      isPartial: false,
    });
    fixture.runs[1].finish();
    await vi.waitFor(async () =>
      expect((await c.snapshot()).state.status).toBe("idle"),
    );
    const jobs = (await c.snapshot()).state.jobs;
    expect(jobs.map((j) => j.status)).toEqual(["completed", "completed"]);
    expect(jobs.map((j) => j.detectedLanguage)).toEqual(["en", "es"]);
    expect(fixture.translationCalls).toEqual(["Hello"]);
    expect(fixture.sessions.map((s) => s.sourceLanguage)).toEqual([
      "en-US",
      "es-ES",
    ]);
    expect(
      fixture.saved.some(
        (s) => s.originalText === "Hola" && s.translatedText === "Hola",
      ),
    ).toBe(true);
    expect((await c.snapshot()).state.settings.save).toBe("none");
    await c.dispose();
  });
  it("clears the visible transcript without deleting its saved session and refuses while capturing", async () => {
    const { c } = await controller();
    await c.start("persistent");
    await vi.waitFor(() => expect(fixture.event).toBeDefined());
    await expect(c.clear()).rejects.toThrow("Detén");
    fixture.event!({
      type: "segment",
      id: "1",
      text: "saved text",
      isPartial: false,
    });
    await c.stop();
    const session = (await c.snapshot()).state.sessionId;
    await c.clear();
    expect((await c.snapshot()).segments).toEqual([]);
    expect(fixture.sessions.some((s) => s.id === session)).toBe(true);
    expect(fixture.saved.some((s) => s.originalText === "saved text")).toBe(
      true,
    );
    await c.dispose();
  });
  it("rejects a stale application before loading recognition or starting capture", async () => {
    const { c } = await controller();
    await c.settings({
      ...(await c.snapshot()).state.settings,
      source: "process",
      pid: 987654,
    });
    await c.start("ghost");
    await vi.waitFor(async () =>
      expect((await c.snapshot()).state.status).toBe("error"),
    );
    expect((await c.snapshot()).state.error).toContain("ya no está disponible");
    expect(fixture.runs).toHaveLength(0);
    await c.dispose();
  });
  it("updates partials in place, persists only final phrases and flushes stop", async () => {
    const { c } = await controller();
    await c.start("persistent");
    await vi.waitFor(() => expect(fixture.event).toBeDefined());
    fixture.event!({
      type: "segment",
      id: "0",
      text: "partial",
      isPartial: true,
      startTime: 0,
      endTime: 1,
    });
    expect(fixture.saved).toHaveLength(0);
    fixture.event!({
      type: "segment",
      id: "0",
      text: "final text",
      isPartial: false,
      startTime: 0,
      endTime: 2,
    });
    expect((await c.snapshot()).segments).toHaveLength(1);
    expect(fixture.saved[0].originalText).toBe("final text");
    await c.stop();
    expect((await c.snapshot()).state.status).toBe("idle");
    await c.dispose();
  });
  it("never persists original text in translation-only history", async () => {
    const { c } = await controller();
    await c.settings({
      ...(await c.snapshot()).state.settings,
      translate: true,
      targetLanguage: "en",
      save: "translation",
    });
    await c.start("persistent");
    await vi.waitFor(() => expect(fixture.event).toBeDefined());
    fixture.event!({
      type: "segment",
      id: "0",
      text: "privado",
      isPartial: false,
    });
    await vi.waitFor(() =>
      expect(fixture.saved.at(-1).translatedText).toBe("translated privado"),
    );
    expect(fixture.saved.every((s) => s.originalText === "")).toBe(true);
    await c.stop();
    await c.dispose();
  });
  it("does not create database sessions when history is disabled", async () => {
    const { c } = await controller();
    await c.settings({ ...(await c.snapshot()).state.settings, save: "none" });
    await c.start("ghost");
    await vi.waitFor(() => expect(fixture.event).toBeDefined());
    fixture.event!({
      type: "segment",
      id: "0",
      text: "temporary",
      isPartial: false,
    });
    expect(fixture.sessions).toHaveLength(0);
    expect(fixture.saved).toHaveLength(0);
    expect((await c.snapshot()).segments[0].text).toBe("temporary");
    await c.stop();
    await c.dispose();
  });
  it("rejects another capture but changes the input without creating a new session", async () => {
    const { c } = await controller();
    await c.start("persistent");
    await vi.waitFor(() => expect(fixture.event).toBeDefined());
    await expect(c.start("ghost")).rejects.toThrow("activa");
    const id = (await c.snapshot()).state.sessionId;
    await c.settings({ ...(await c.snapshot()).state.settings, source: "mic" });
    expect((await c.snapshot()).state.sessionId).toBe(id);
    expect(fixture.runs).toHaveLength(1);
    expect(
      fixture.commands.some(
        (fields) => fields[1] === "mic" && fields[2] === "mic",
      ),
    ).toBe(true);
    await c.stop();
    await c.dispose();
  });
});

describe("Restoring incomplete translations from disk", () => {
  it("reconstructs the original session policy and retries saved incomplete phrases", async () => {
    const { c } = await controller();
    fixture.sessions.push({
      id: "old",
      title: "Old",
      sourceLanguage: "es-ES",
      targetLanguage: "en",
      metadataJson: JSON.stringify({ save: "both" }),
    });
    fixture.saved.push({
      id: "old:0",
      sessionId: "old",
      speaker: "SYSTEM",
      startTime: 0,
      endTime: 1,
      originalText: "recuperado",
    });
    expect(c.openSession("old")[0].translationStatus).toBe("error");
    await c.retryTranslations("old");
    expect(fixture.saved.at(-1).translatedText).toBe("translated recuperado");
    await c.dispose();
  });
  it("explains when translation-only persistence cannot recover a missing original", async () => {
    const { c } = await controller();
    fixture.sessions.push({
      id: "only",
      sourceLanguage: "es-ES",
      targetLanguage: "en",
      metadataJson: JSON.stringify({ save: "translation" }),
    });
    fixture.saved.push({
      id: "only:0",
      sessionId: "only",
      speaker: "SYSTEM",
      startTime: 0,
      endTime: 1,
      originalText: "",
    });
    await expect(c.retryTranslations("only")).rejects.toThrow("no conservó");
    await c.dispose();
  });
});

describe("Explicit microphone ownership", () => {
  it("coalesces newer drafts while busy and starts the latest when translation finishes", async () => {
    const { c } = await controller();
    fixture.holdTranslation = true;
    await c.settings({
      ...(await c.snapshot()).state.settings,
      liveProfile: "fast",
      translate: true,
      display: "both",
    });
    await c.start("persistent");
    await vi.waitFor(() => expect(fixture.runs).toHaveLength(1));
    fixture.event?.({
      type: "segment",
      id: "d",
      text: "one two three.",
      isPartial: true,
    });
    await vi.waitFor(() => expect(fixture.translationCalls).toHaveLength(1));
    fixture.event?.({
      type: "segment",
      id: "d",
      text: "one two three. four five six.",
      isPartial: true,
    });
    fixture.event?.({
      type: "segment",
      id: "d",
      text: "one two three. latest added sentence.",
      isPartial: true,
    });
    fixture.releaseTranslation?.();
    await vi.waitFor(
      () => expect(fixture.translationCalls[1]).toBe("latest added sentence."),
      { timeout: 2000 },
    );
    expect(fixture.translationCalls).not.toContain("four five six.");
    await c.stop();
    await c.dispose();
  });
  it("translates live drafts in the fast profile without persisting them as final text", async () => {
    const { c } = await controller();
    await c.settings({
      ...(await c.snapshot()).state.settings,
      liveProfile: "fast",
      translate: true,
      display: "both",
    });
    await c.start("ghost");
    await vi.waitFor(() => expect(fixture.runs).toHaveLength(1));
    fixture.event?.({
      type: "segment",
      id: "draft",
      text: "These are five spoken words.",
      isPartial: true,
    });
    await vi.waitFor(async () =>
      expect((await c.snapshot()).segments[0].translationPreview).toContain(
        "translated",
      ),
    );
    expect(fixture.saved).toHaveLength(0);
    await c.stop();
    await c.dispose();
  });
  it("releases translation on original-only selection without stopping audio capture", async () => {
    const { c } = await controller();
    const initial = (await c.snapshot()).state.settings;
    await c.settings({
      ...initial,
      translate: true,
      display: "both",
      save: "both",
    });
    await c.start("persistent");
    await vi.waitFor(() => expect(fixture.runs).toHaveLength(1));
    fixture.event?.({ type: "listening" });
    await c.settings({
      ...(await c.snapshot()).state.settings,
      translate: false,
      display: "original",
    });
    fixture.event?.({
      type: "segment",
      id: "later",
      text: "still listening",
      isPartial: false,
    });
    const snapshot = await c.snapshot();
    expect(snapshot.state.status).toBe("listening");
    expect(snapshot.segments[0].translationStatus).toBe("off");
    expect(snapshot.segments[0].translation).toBeUndefined();
    await c.stop();
    await c.dispose();
  });
  it("keeps native segment ids separate while both inputs share one managed engine", async () => {
    const { c } = await controller();
    await c.settings({
      ...(await c.snapshot()).state.settings,
      source: "system",
      includeMicrophone: true,
      save: "both",
      translate: true,
      targetLanguage: "en",
    });
    await c.start("persistent");
    await vi.waitFor(() => expect(fixture.runs).toHaveLength(1));
    fixture.runs[0].event({
      type: "segment",
      id: "0",
      text: "external audio",
      source: "system",
      isPartial: false,
      startTime: 0,
      endTime: 1,
    });
    fixture.runs[0].event({
      source: "mic",
      type: "segment",
      id: "0",
      text: "my microphone",
      isPartial: false,
      startTime: 0,
      endTime: 1,
    });
    expect(fixture.runs[0].args).toContain("--also-mic");
    const items = (await c.snapshot()).segments;
    expect(items).toHaveLength(2);
    expect(new Set(items.map((i) => i.id)).size).toBe(2);
    expect(items.find((i) => i.source === "mic")?.sourceName).toContain(
      "Mi micrófono",
    );
    expect(
      fixture.saved.some(
        (i) => i.originalText === "my microphone" && i.speaker === "TÚ",
      ),
    ).toBe(true);
    await c.stop();
    expect((await c.snapshot()).state.status).toBe("idle");
    await c.dispose();
  });
  it("never starts a microphone engine unless explicitly selected", async () => {
    const { c } = await controller();
    await c.start("persistent");
    await vi.waitFor(() => expect(fixture.runs).toHaveLength(1));
    expect(
      fixture.runs[0].args[fixture.runs[0].args.indexOf("--source") + 1],
    ).toBe("system");
    await c.stop();
    await c.dispose();
  });
  it("finishes an orphan partial rather than leaving its translation pending forever", async () => {
    const { c } = await controller();
    await c.start("persistent");
    await vi.waitFor(() => expect(fixture.runs).toHaveLength(1));
    fixture.runs[0].event({
      type: "segment",
      id: "0",
      text: "last words",
      isPartial: true,
      startTime: 0,
      endTime: 1,
    });
    await c.stop();
    expect((await c.snapshot()).segments[0].final).toBe(true);
    expect(fixture.saved.at(-1).originalText).toBe("last words");
    await c.dispose();
  });
  it("reports that no translations are pending instead of silently returning", async () => {
    const { c } = await controller();
    const result = await c.retryTranslations();
    expect(result.total).toBe(0);
    expect(result.message).toContain("Selecciona");
    await c.dispose();
  });
});
