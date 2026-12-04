import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createServer } from "node:net";
import { randomUUID } from "node:crypto";

export function translationPrompt(
  text: string,
  source: "en" | "es",
  target: "en" | "es",
): string {
  const names = { en: "English", es: "Spanish" };
  const safe = text.replace(
    /<(bos|eos|start_of_turn|end_of_turn)>/gu,
    "＜$1＞",
  );
  return `<start_of_turn>user\nYou are a professional ${names[source]} (${source}) to ${names[target]} (${target}) translator. Your goal is to accurately convey the meaning and nuances of the original ${names[source]} text while adhering to ${names[target]} grammar, vocabulary, and cultural sensitivities.\nProduce only the ${names[target]} translation, without any additional explanations or commentary. Please translate the following ${names[source]} text into ${names[target]}:\n\n\n${safe}<end_of_turn>\n<start_of_turn>model\n`;
}
export class NativeTranslator {
  private child?: ChildProcessWithoutNullStreams;
  private completion?: Promise<void>;
  private lifetime = new AbortController();
  private base = "";
  private key = randomUUID();
  private logs = "";
  private failure = "";
  constructor(
    private source: "en" | "es",
    private target: "en" | "es",
  ) {}
  get isRunning(): boolean {
    return (
      !!this.child &&
      this.child.exitCode === null &&
      !this.failure &&
      !this.lifetime.signal.aborted
    );
  }
  setLanguages(source:"en"|"es",target:"en"|"es"){this.source=source;this.target=target;}
  async start(host: string, executable: string, model: string): Promise<void> {
    const socket = createServer();
    await new Promise<void>((resolve, reject) => {
      socket.once("error", reject);
      socket.listen(0, "127.0.0.1", resolve);
    });
    const port = (socket.address() as { port: number }).port;
    await new Promise<void>((resolve) => socket.close(() => resolve()));
    this.lifetime.signal.throwIfAborted();
    this.base = "http://127.0.0.1:" + port;
    const child = spawn(
      host,
      [
        executable,
        "-m",
        model,
        "-ngl",
        "all",
        "--device",
        "Vulkan0",
        "-c",
        "1024",
        "-np",
        "1",
        "-t",
        "2",
        "-tb",
        "4",
        "-fa",
        "auto",
        "--host",
        "127.0.0.1",
        "--port",
        String(port),
        "--api-key",
        this.key,
      ],
      { windowsHide: true },
    );
    this.child = child;
    child.stdin.on("error", () => {});
    child.stdout.resume();
    child.stderr.on("data", (b) => (this.logs = (this.logs + b).slice(-16000)));
    this.completion = new Promise((resolve) => {
      child.once("error", (error) => {
        this.failure = error.message;
        resolve();
      });
      child.once("close", () => resolve());
    });
    let ready = false;
    for (let i = 0; i < 1200 && !this.lifetime.signal.aborted; i++) {
      if (child.exitCode !== null || this.failure)
        throw new Error(
          "No se pudo cargar la traducción GPU avanzada: " +
            (this.failure || this.logs.slice(-1800)),
        );
      try {
        const r = await fetch(this.base + "/health", {
          headers: { Authorization: "Bearer " + this.key },
          signal: AbortSignal.any([
            this.lifetime.signal,
            AbortSignal.timeout(1000),
          ]),
        });
        if (r.ok) {
          ready = true;
          break;
        }
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    if (!ready)
      throw new Error("La traducción GPU avanzada no terminó de cargar");
    // Compile/warm the first prompt before audio capture starts. Discard this text.
    await this.translate(
      this.source === "en"
        ? "The translation is ready."
        : "La traducción está lista.",
    );
  }
  async translate(
    text: string,
    partial?: (text: string) => void,
  ): Promise<string> {
    const response = await fetch(this.base + "/completion", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + this.key,
      },
      signal: AbortSignal.any([
        this.lifetime.signal,
        AbortSignal.timeout(30000),
      ]),
      body: JSON.stringify({
        prompt: translationPrompt(text, this.source, this.target),
        temperature: 0,
        n_predict: 256,
        stream: true,
        cache_prompt: true,
        stop: ["<end_of_turn>"],
      }),
    });
    if (!response.ok || !response.body)
      throw new Error(
        "Traducción GPU avanzada: respuesta HTTP " + response.status,
      );
    const decoder = new TextDecoder();
    let buffer = "",
      output = "";
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
      buffer += decoder.decode(chunk, { stream: true });
      let split;
      while ((split = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, split).trim();
        buffer = buffer.slice(split + 1);
        if (!line.startsWith("data:")) continue;
        const raw = line.slice(5).trim();
        if (!raw || raw === "[DONE]") continue;
        const event = JSON.parse(raw);
        if (event.error)
          throw new Error("El modelo GPU no pudo traducir esta frase");
        if (typeof event.content === "string" && event.content) {
          output += event.content;
          partial?.(output.trim());
        }
      }
    }
    if (!output.trim())
      throw new Error("La traducción GPU avanzada quedó vacía");
    return output.trim();
  }
  async dispose(): Promise<void> {
    this.lifetime.abort();
    const child = this.child;
    this.child = undefined;
    if (!child) return;
    child.stdin.end("stop\n");
    const timer = setTimeout(() => child.kill(), 3000);
    try {
      await this.completion;
    } finally {
      clearTimeout(timer);
    }
  }
}
