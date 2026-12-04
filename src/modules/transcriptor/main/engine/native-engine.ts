import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";

export interface NativeEvent {
  inputId?: string;
  configurationVersion?: number;
  speechSeconds?: number;
  status?: "connecting"|"reconfiguring"|"listening"|"off"|"error";
  source?: string;
  type: string;
  id?: string;
  text?: string;
  startTime?: number;
  endTime?: number;
  isPartial?: boolean;
  language?: string;
  error?: string;
  progress?: number;
  level?: number;
}
export function command(executable: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, { windowsHide: true });
    let output = "",
      errors = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error("El motor no respondió a tiempo"));
    }, 30000);
    child.stdout.on("data", (b) => {
      output += b;
      if (output.length > 2_000_000) child.kill();
    });
    child.stderr.on("data", (b) => {
      errors = (errors + b).slice(-12000);
    });
    child.once("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.once("close", (code) => {
      clearTimeout(timer);
      code === 0
        ? resolve(output)
        : reject(new Error(errors || `Motor: salida ${code}`));
    });
  });
}
export class NativeEngine {
  private child?: ChildProcessWithoutNullStreams;
  private completion?: Promise<void>;
  private cancelled = false;
  constructor(private executable: string) {}
  run(args: string[], onEvent: (event: NativeEvent) => void): Promise<void> {
    if (this.child) throw new Error("El motor ya está ocupado");
    this.cancelled = false;
    const child = spawn(this.executable, [...args, "--managed", "1"], {
      windowsHide: true,
    });
    this.child = child;
    child.stdin.on("error", () => {}); // Exit races must not become an unhandled EPIPE in Electron.
    let errors = "",
      reportedError = "";
    const startup = setTimeout(() => {
      reportedError = "El motor no inició en 90 segundos";
      child.kill();
    }, 90000);
    const lines = createInterface({ input: child.stdout });
    lines.on("line", (line) => {
      try {
        const e = JSON.parse(line) as NativeEvent;
        if (e.type === "ready") clearTimeout(startup);
        if (e.type === "error") reportedError = e.error || "Error del motor";
        onEvent(e);
      } catch (error) {
        reportedError = `No se pudo procesar la respuesta del motor: ${String(error)}`;
        child.kill();
      }
    });
    child.stderr.on("data", (data) => {
      errors = (errors + data).slice(-16000);
    });
    this.completion = new Promise<void>((resolve, reject) => {
      child.once("error", (error) => {
        clearTimeout(startup);
        reject(error);
      });
      child.once("close", (code) => {
        clearTimeout(startup);
        lines.close();
        this.child = undefined;
        if (this.cancelled) reject(new Error("Cancelado"));
        else if (code !== 0 || reportedError)
          reject(new Error(reportedError || errors || `Motor: salida ${code}`));
        else resolve();
      });
    });
    return this.completion;
  }
  async stop(): Promise<void> {
    if (!this.child) return;
    const child = this.child;
    child.stdin.write("stop\n");
    const timer = setTimeout(() => child.kill(), 15000);
    try {
      await this.completion;
    } finally {
      clearTimeout(timer);
    }
  }
  command(fields: string[]): Promise<void> {
    if(!this.child || this.child.stdin.destroyed) return Promise.reject(new Error("El motor no está disponible"));
    if(fields.some(value=>/[\r\n\t]/u.test(value)))return Promise.reject(new Error("Control de motor inválido"));
    return new Promise((resolve,reject)=>this.child!.stdin.write(fields.join("\t")+"\n",error=>error?reject(error):resolve()));
  }
  cancel(): void {
    this.cancelled = true;
    this.child?.kill();
  }
}
