import type { IpcMainEvent, IpcMainInvokeEvent } from "electron";
import type {
  DesktopModule,
  ModuleContext,
  ModuleRegistration,
  ModuleStatus,
} from "../../contracts/module";

interface Entry {
  registration: ModuleRegistration;
  status: ModuleStatus;
  instance?: DesktopModule;
  activation?: Promise<DesktopModule>;
}

/** Owns module lifetimes; knows no audio, models or transcription tables. */
export class ModuleHost {
  private readonly entries = new Map<string, Entry>();
  private readonly channels = new Set<string>();
  private closing = false;
  private shutdown?: Promise<void>;

  constructor(private readonly context: ModuleContext) {}

  register(registration: ModuleRegistration): void {
    if (this.closing) throw new Error("TYN is closing");
    const id = registration.manifest.id;
    if (this.entries.has(id)) throw new Error(`Duplicate module: ${id}`);
    const channels = [
      ...registration.invokeChannels,
      ...(registration.messageChannels ?? []),
    ];
    if (
      new Set(channels).size !== channels.length ||
      channels.some((c) => this.channels.has(c))
    )
      throw new Error(`Duplicate module channel in ${id}`);
    channels.forEach((c) => this.channels.add(c));
    this.entries.set(id, { registration, status: "inactive" });
  }

  list(): { id: string; status: ModuleStatus }[] {
    return [...this.entries].map(([id, entry]) => ({
      id,
      status: entry.status,
    }));
  }

  private entry(id: string): Entry {
    const entry = this.entries.get(id);
    if (!entry) throw new Error(`Unknown module: ${id}`);
    return entry;
  }

  async activate(id: string): Promise<DesktopModule> {
    if (this.closing) throw new Error("TYN is closing");
    const entry = this.entry(id);
    if (entry.instance) return entry.instance;
    if (entry.activation) return entry.activation;
    entry.status = "activating";
    entry.activation = Promise.resolve()
      .then(() => entry.registration.load(this.context))
      .then(async (instance) => {
        const missing = entry.registration.invokeChannels.filter(
          (c) => !instance.handlers[c],
        );
        const missingMessages = (
          entry.registration.messageChannels ?? []
        ).filter((c) => !instance.messages?.[c]);
        if (missing.length || missingMessages.length) {
          await instance.dispose();
          throw new Error(
            `Module ${id} is missing handlers: ${[...missing, ...missingMessages].join(", ")}`,
          );
        }
        entry.instance = instance;
        entry.status = "active";
        return instance;
      })
      .catch((error) => {
        entry.status = "error";
        throw error;
      })
      .finally(() => {
        entry.activation = undefined;
      });
    return entry.activation;
  }

  async invoke(
    id: string,
    channel: string,
    event: IpcMainInvokeEvent,
    args: unknown[],
  ): Promise<unknown> {
    const entry = this.entry(id);
    if (!entry.registration.invokeChannels.includes(channel))
      throw new Error(`Undeclared channel: ${channel}`);
    const module = await this.activate(id);
    if (this.closing) throw new Error("TYN is closing");
    return module.handlers[channel](event, ...args);
  }

  async message(
    id: string,
    channel: string,
    event: IpcMainEvent,
    args: unknown[],
  ): Promise<void> {
    const entry = this.entry(id);
    if (!entry.registration.messageChannels?.includes(channel))
      throw new Error(`Undeclared channel: ${channel}`);
    const module = await this.activate(id);
    if (this.closing) throw new Error("TYN is closing");
    module.messages![channel](event, ...args);
  }

  dispose(): Promise<void> {
    if (this.shutdown) return this.shutdown;
    this.closing = true;
    this.shutdown = (async () => {
      const results = await Promise.allSettled(
        [...this.entries.values()].map(async (entry) => {
          if (entry.activation) {
            try {
              await entry.activation;
            } catch {
              return;
            }
          }
          if (!entry.instance) return;
          entry.status = "deactivating";
          try {
            await entry.instance.dispose();
            entry.instance = undefined;
            entry.status = "inactive";
          } catch (error) {
            entry.status = "error";
            throw error;
          }
        }),
      );
      const errors = results.filter(
        (r): r is PromiseRejectedResult => r.status === "rejected",
      );
      if (errors.length)
        throw new AggregateError(
          errors.map((r) => r.reason),
          "Module shutdown failed",
        );
    })();
    return this.shutdown;
  }
}
