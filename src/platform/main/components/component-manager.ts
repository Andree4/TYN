import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import {
  mkdir,
  stat,
  readFile,
  writeFile,
  rename,
  rm,
  statfs,
} from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";

export interface ComponentFile {
  path: string;
  url: string;
  bytes: number;
  sha256: string;
  seed?: string;
}
export interface ComponentDefinition {
  id: string;
  name: string;
  license: string;
  files: ComponentFile[];
}
export interface ComponentStatus {
  id: string;
  name: string;
  license: string;
  bytes: number;
  downloaded: number;
  status:
    "missing" | "checking" | "downloading" | "verifying" | "ready" | "error";
  error?: string;
}
export class ComponentManager {
  private definitions = new Map<string, ComponentDefinition>();
  private statuses = new Map<string, ComponentStatus>();
  private active = new Map<string, AbortController>();
  constructor(
    readonly root: string,
    private changed: () => void,
  ) {}
  register(definition: ComponentDefinition): void {
    if (this.definitions.has(definition.id))
      throw new Error("Componente duplicado");
    for (const file of definition.files) {
      if (
        !/^[a-f0-9]{64}$/.test(file.sha256) ||
        !Number.isSafeInteger(file.bytes) ||
        file.bytes < 1 ||
        new URL(file.url).protocol !== "https:"
      )
        throw new Error("Manifest inválido");
      this.path(file.path);
    }
    this.definitions.set(definition.id, definition);
    this.statuses.set(definition.id, {
      id: definition.id,
      name: definition.name,
      license: definition.license,
      bytes: definition.files.reduce((n, f) => n + f.bytes, 0),
      downloaded: 0,
      status: "missing",
    });
  }
  path(relative: string): string {
    const full = resolve(this.root, relative);
    if (
      !full.startsWith(
        resolve(this.root) + (process.platform === "win32" ? "\\" : "/"),
      )
    )
      throw new Error("Ruta de componente inválida");
    return full;
  }
  list(): ComponentStatus[] {
    return [...this.statuses.values()].map((s) => ({ ...s }));
  }
  ready(id: string): boolean {
    return this.statuses.get(id)?.status === "ready";
  }
  private update(id: string, patch: Partial<ComponentStatus>): void {
    Object.assign(this.statuses.get(id)!, patch);
    this.changed();
  }
  async verify(id: string): Promise<boolean> {
    const definition = this.definitions.get(id);
    if (!definition) throw new Error("Componente desconocido");
    this.update(id, { status: "checking", error: undefined });
    try {
      for (const file of definition.files) {
        const path = this.path(file.path);
        const info = await stat(path);
        if (info.size !== file.bytes) throw new Error("Tamaño incorrecto");
        let receipt: { sha256?: string; mtimeMs?: number } = {};
        try {
          receipt = JSON.parse(await readFile(path + ".verified.json", "utf8"));
        } catch {}
        if (
          receipt.sha256 !== file.sha256 ||
          receipt.mtimeMs !== info.mtimeMs
        ) {
          if ((await this.hash(path)) !== file.sha256)
            throw new Error("Archivo corrupto");
          await writeFile(
            path + ".verified.json",
            JSON.stringify({ sha256: file.sha256, mtimeMs: info.mtimeMs }),
          );
        }
      }
      this.update(id, {
        status: "ready",
        downloaded: this.statuses.get(id)!.bytes,
      });
      return true;
    } catch {
      this.update(id, { status: "missing", downloaded: 0 });
      return false;
    }
  }
  async inspect(): Promise<void> {
    for (const id of this.definitions.keys()) await this.verify(id);
  }
  private async hash(path: string): Promise<string> {
    const hash = createHash("sha256");
    for await (const part of createReadStream(path)) hash.update(part);
    return hash.digest("hex");
  }
  cancel(id: string): void {
    this.active.get(id)?.abort();
  }
  async install(id: string): Promise<void> {
    const definition = this.definitions.get(id);
    if (!definition) throw new Error("Componente desconocido");
    if (this.active.has(id)) throw new Error("Ya se está descargando");
    const abort = new AbortController();
    this.active.set(id, abort);
    await mkdir(this.root, { recursive: true });
    let completed = 0;
    this.update(id, { status: "downloading", downloaded: 0, error: undefined });
    try {
      const disk = await statfs(this.root);
      if (
        disk.bavail * disk.bsize <
        this.statuses.get(id)!.bytes + 100 * 1024 * 1024
      )
        throw new Error("Espacio libre insuficiente");
      for (const file of definition.files) {
        const destination = this.path(file.path);
        await mkdir(dirname(destination), { recursive: true });
        if (
          (await stat(destination)
            .then((s) => s.size === file.bytes)
            .catch(() => false)) &&
          (await this.hash(destination)) === file.sha256
        ) {
          completed += file.bytes;
          continue;
        }
        const part = destination + ".part";
        let offset = 0;
        try {
          offset = (await stat(part)).size;
        } catch {}
        if (offset > file.bytes) {
          await rm(part, { force: true });
          offset = 0;
        }
        if (offset === file.bytes) {
          if ((await this.hash(part)) === file.sha256) {
            await rename(part, destination);
            completed += file.bytes;
            continue;
          }
          await rm(part, { force: true });
          offset = 0;
        }
        let stream: Readable;
        if (
          file.seed &&
          (await stat(file.seed)
            .then((s) => s.size === file.bytes)
            .catch(() => false))
        ) {
          offset = 0;
          stream = createReadStream(file.seed);
        } else {
          const response = await fetch(file.url, {
            headers: offset ? { Range: `bytes=${offset}-` } : {},
            signal: abort.signal,
          });
          if (!response.ok || !response.body)
            throw new Error(`Descarga HTTP ${response.status}`);
          if (response.status !== 206) offset = 0;
          stream = Readable.fromWeb(response.body as any);
        }
        let received = offset,
          lastUpdate = 0;
        const progress = new Transform({
          transform: (chunk, _encoding, callback) => {
            received += chunk.length;
            if (received > file.bytes) {
              callback(new Error("Descarga mayor que el manifest"));
              return;
            }
            if (Date.now() - lastUpdate > 150) {
              this.update(id, {
                status: "downloading",
                downloaded: completed + received,
              });
              lastUpdate = Date.now();
            }
            callback(null, chunk);
          },
        });
        await pipeline(
          stream,
          progress,
          createWriteStream(part, { flags: offset ? "a" : "w" }),
          { signal: abort.signal },
        );
        this.update(id, { status: "verifying" });
        if (
          received !== file.bytes ||
          (await this.hash(part)) !== file.sha256
        ) {
          await rm(part, { force: true });
          throw new Error(`Integridad incorrecta: ${file.path}. Reintenta.`);
        }
        abort.signal.throwIfAborted();
        await rename(part, destination);
        const info = await stat(destination);
        await writeFile(
          destination + ".verified.json",
          JSON.stringify({ sha256: file.sha256, mtimeMs: info.mtimeMs }),
        );
        completed += file.bytes;
      }
      this.update(id, { status: "ready", downloaded: completed });
    } catch (error) {
      this.update(id, {
        status: abort.signal.aborted ? "missing" : "error",
        error: abort.signal.aborted ? undefined : String(error),
      });
      throw error;
    } finally {
      this.active.delete(id);
    }
  }
  async remove(id: string): Promise<void> {
    if (this.active.has(id)) throw new Error("Cancela la descarga primero");
    const definition = this.definitions.get(id);
    if (!definition) throw new Error("Componente desconocido");
    for (const file of definition.files)
      for (const suffix of ["", ".part", ".verified.json"])
        await rm(this.path(file.path) + suffix, { force: true });
    this.update(id, { status: "missing", downloaded: 0, error: undefined });
  }
  dispose(): void {
    for (const controller of this.active.values()) controller.abort();
  }
}
