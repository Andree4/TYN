import { parentPort, workerData } from "node:worker_threads";
const { pipeline, env, LogitsProcessor, LogitsProcessorList, TextStreamer } =
  await import(workerData.module);
env.allowRemoteModels = false;
env.allowLocalModels = true;
env.useBrowserCache = false;
try {
  const translate = await pipeline("translation", workerData.model, {
    device: workerData.device ?? "dml",
    dtype: workerData.dtype ?? "fp32",
    local_files_only: true,
    session_options: {
      executionMode: "sequential",
      enableMemPattern: false,
      intraOpNumThreads: 2,
      interOpNumThreads: 1,
    },
  });
  // Yield between decoder tokens. This is cooperative pacing, not a hard GPU percentage cap.
  const pause = new Int32Array(new SharedArrayBuffer(4));
  class SharedGpuPacing extends LogitsProcessor {
    last = performance.now();
    _call(_ids, logits) {
      const now = performance.now();
      const delay = Math.max(8, Math.min(60, now - this.last));
      Atomics.wait(pause, 0, 0, delay);
      this.last = performance.now();
      return logits;
    }
  }
  parentPort.postMessage({ type: "ready" });
  parentPort.on("message", async ({ id, text }) => {
    try {
      // Keep all sentences: Marian can terminate after the first sentence of a long input.
      const sentences = String(text).match(
        /[^.!?。！？]+[.!?。！？]*|[.!?。！？]+/gu,
      ) ?? [text];
      const chunks = sentences.flatMap((sentence) => {
        const words = sentence.trim().split(/\s+/u);
        const parts = [];
        let current = "";
        for (const word of words) {
          if (
            current.length + word.length >
              (workerData.profile === "fast"
                ? 140
                : workerData.profile === "context"
                  ? 640
                  : 320) &&
            current
          ) {
            parts.push(current);
            current = "";
          }
          current += (current ? " " : "") + word;
        }
        if (current) parts.push(current);
        return parts;
      });
      const output = [];
      for (const chunk of chunks) {
        const processors = new LogitsProcessorList();
        if (
          (workerData.device ?? "dml") === "dml" &&
          workerData.priority !== "maximum" &&
          workerData.profile !== "fast"
        )
          processors.push(new SharedGpuPacing());
        let current = "";
        const streamer = new TextStreamer(translate.tokenizer, {
          skip_prompt: true,
          skip_special_tokens: true,
          callback_function: (text) => {
            current += text;
            parentPort.postMessage({
              id,
              partial: output.join(" ") + (output.length ? " " : "") + current,
            });
          },
        });
        const result = await translate(chunk, {
          streamer,
          max_new_tokens: 256,
          logits_processor: processors,
          num_beams: 1,
        });
        if (!result[0]?.translation_text)
          throw new Error("Frase traducida vacía");
        output.push(result[0].translation_text);
      }
      const translated = output.join(" ");
      if (!translated) throw new Error("La traducción quedó vacía");
      parentPort.postMessage({ id, text: translated });
    } catch (error) {
      parentPort.postMessage({ id, error: String(error) });
    }
  });
} catch (error) {
  parentPort.postMessage({ type: "error", error: String(error) });
}
