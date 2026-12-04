import { NativeTranslator } from "./native-translator";
import { Worker } from "node:worker_threads";
import { pathToFileURL } from "node:url";
export class Translator {
  constructor(
    private report?: (timing: {
      engine: string;
      queueMs: number;
      firstTextMs?: number;
      runMs: number;
      failed: boolean;
    }) => void,
  ) {}
  private device = "dml";
  private worker?: Worker;
  private native?: NativeTranslator;
  private serial = Promise.resolve();
  private counter = 0;
  private pending = new Map<
    number,
    {
      resolve: (text: string) => void;
      reject: (error: Error) => void;
      partial?: (text: string) => void;
    }
  >();
  private queued = 0;
  private prepared = false;
  private generation = 0;
  get isBusy(): boolean {
    return this.queued > 0;
  }
  get isPrepared(): boolean {
    return this.prepared && (!this.native || this.native.isRunning);
  }
  setDirection(source:"en"|"es",target:"en"|"es"):boolean {if(!this.native||!this.isPrepared)return false;this.native.setLanguages(source,target);return true;}
  async prepareNative(
    host: string,
    executable: string,
    model: string,
    source: "en" | "es",
    target: "en" | "es",
  ): Promise<void> {
    await this.dispose();
    this.device = "vulkan";
    const native = new NativeTranslator(source, target);
    this.native = native;
    try {
      await native.start(host, executable, model);
      this.prepared = true;
    } catch (error) {
      await this.dispose();
      throw error;
    }
  }
  async prepare(
    workerPath: string,
    modelPath: string,
    device: "cpu" | "dml" = "dml",
    dtype: "q8" | "fp32" | "fp16" = "fp32",
    priority: "shared" | "maximum" = "shared",
    profile: "fast" | "balanced" | "context" = "balanced",
  ): Promise<void> {
    await this.dispose();
    this.device = device;
    const worker = new Worker(workerPath, {
      workerData: {
        device,
        dtype,
        priority,
        profile,
        model: modelPath.replaceAll("\\", "/"),
        module: pathToFileURL(require.resolve("@huggingface/transformers"))
          .href,
      },
    });
    this.worker = worker;
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("El traductor tardó demasiado en cargar")),
        90000,
      );
      const fail = (e: Error) => {
        clearTimeout(timer);
        reject(e);
        if (this.worker !== worker) return;
        this.prepared = false;
        this.worker = undefined;
        for (const p of this.pending.values()) p.reject(e);
        this.pending.clear();
      };
      worker.on("error", fail);
      worker.on("exit", (code) => {
        if (code !== 0 || this.worker === worker)
          fail(new Error(`Traducción finalizada: ${code}`));
      });
      worker.on("message", (message) => {
        if (this.worker !== worker) return;
        if (message.type === "ready") {
          this.prepared = true;
          clearTimeout(timer);
          resolve();
        } else if (message.type === "error") fail(new Error(message.error));
        else {
          const p = this.pending.get(message.id);
          if (p && message.partial !== undefined) {
            p.partial?.(message.partial);
            return;
          }
          if (p) {
            this.pending.delete(message.id);
            message.error
              ? p.reject(new Error(message.error))
              : p.resolve(message.text);
          }
        }
      });
    }).catch(async (error) => {
      await this.dispose();
      throw error;
    });
  }
  translate(text: string, partial?: (text: string) => void): Promise<string> {
    if (this.queued >= 8)
      return Promise.reject(
        new Error(
          "La traducción no alcanza el ritmo del audio; reintenta los pendientes al detener",
        ),
      );
    const requested = performance.now();
    this.queued++;
    const generation = this.generation;
    const task = this.serial.then(
      () =>
        new Promise<string>((resolve, reject) => {
          if (
            (!this.worker && !this.native) ||
            generation !== this.generation
          ) {
            reject(new Error("Traductor no preparado"));
            return;
          }
          const dispatched = performance.now();
          let first = 0;
          const device = this.device;
          const onPartial = (value: string) => {
            if (!first && value.trim()) first = performance.now();
            partial?.(value);
          };
          const report = (failed: boolean) =>
            this.report?.({
              engine: device,
              queueMs: Math.round(dispatched - requested),
              firstTextMs: first ? Math.round(first - dispatched) : undefined,
              runMs: Math.round(performance.now() - dispatched),
              failed,
            });
          const id = ++this.counter;
          const timer = setTimeout(() => {
            this.pending.delete(id);
            reject(new Error("Traducción sin respuesta"));
            void this.dispose();
          }, 30000);
          this.pending.set(id, {
            partial: onPartial,
            resolve: (text) => {
              clearTimeout(timer);
              report(false);
              resolve(text);
            },
            reject: (error) => {
              clearTimeout(timer);
              report(true);
              reject(error);
            },
          });
          if (this.native) {
            void this.native.translate(text, onPartial).then(
              (text) => {
                const p = this.pending.get(id);
                if (p) {
                  this.pending.delete(id);
                  p.resolve(text);
                }
              },
              (error) => {
                const p = this.pending.get(id);
                if (p) {
                  this.pending.delete(id);
                  p.reject(
                    error instanceof Error ? error : new Error(String(error)),
                  );
                }
              },
            );
          } else this.worker!.postMessage({ id, text });
        }),
    );
    this.serial = task
      .then(
        () => {},
        () => {},
      )
      .finally(() => {
        this.queued--;
      });
    return task;
  }
  async drain(): Promise<void> {
    await this.serial;
  }
  async dispose(): Promise<void> {
    this.generation++;
    this.prepared = false;
    for (const p of this.pending.values())
      p.reject(new Error("Traductor cerrado"));
    this.pending.clear();
    const worker = this.worker;
    this.worker = undefined;
    if (worker) await worker.terminate();
    const native = this.native;
    this.native = undefined;
    if (native) await native.dispose();
  }
}
