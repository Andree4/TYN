import { Worker } from "node:worker_threads";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { resolve, dirname } from "node:path";
import { mkdir, readFile, writeFile, copyFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const require = createRequire(import.meta.url);
const source = await readFile(
  "src/modules/transcriptor/main/components/translation-compact.ts",
  "utf8",
);
const parsed = await import("data:text/javascript," + encodeURIComponent(source));
const files = parsed.lightTranslationFiles ?? parsed.compactTranslationFiles;
const root = resolve("labs/transcriptor/components");
for (const direction of ["en-es", "es-en"]) {
  const target = resolve(root, "translation-compact", direction);
  await mkdir(resolve(target, "onnx"), { recursive: true });
  for (const name of [
    "config.json",
    "generation_config.json",
    "tokenizer.json",
    "tokenizer_config.json",
  ])
    await copyFile(
      resolve(root, "translation", direction, name),
      resolve(target, name),
    );
}
for (const file of files) {
  const target = resolve(
    root,
    file.path.replace("translation/", "translation-compact/"),
  );
  let bytes;
  try {
    bytes = await readFile(target);
  } catch {}
  if (
    !bytes ||
    createHash("sha256").update(bytes).digest("hex") !== file.sha256
  ) {
    const response = await fetch(file.url);
    if (!response.ok) throw Error(String(response.status));
    bytes = Buffer.from(await response.arrayBuffer());
    if (
      bytes.length !== file.bytes ||
      createHash("sha256").update(bytes).digest("hex") !== file.sha256
    )
      throw Error("Model integrity failed");
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, bytes);
  }
}
const results = [];
for (const [device, dtype, folder] of [
  ["dml", "fp32", "translation"],
  ["cpu", "q8", "translation-compact"],
]) {
  for (const direction of ["en-es", "es-en"]) {
    const started = performance.now();
    const worker = new Worker(
      resolve("src/modules/transcriptor/main/translation/worker.mjs"),
      {
        workerData: {
          module: pathToFileURL(require.resolve("@huggingface/transformers"))
            .href,
          model: resolve(root, folder, direction).replaceAll("\\", "/"),
          device,
          dtype,
          priority: "shared",
        },
      },
    );
    const text =
      direction === "en-es"
        ? "The microphone is optional. We can read the original and the translation."
        : "El micrófono es opcional. Podemos leer el original y la traducción.";
    try {
      const output = await new Promise((accept, reject) => {
        const timer = setTimeout(
          () => reject(Error("Translation timeout")),
          90000,
        );
        worker.on("error", reject);
        worker.on("message", (message) => {
          if (message.type === "ready") worker.postMessage({ id: 1, text });
          else if (message.error) {
            clearTimeout(timer);
            reject(Error(message.error));
          } else if (message.id === 1 && message.partial === undefined) {
            clearTimeout(timer);
            accept(message.text);
          }
        });
      });
      if (!output || output.split(" ").length < 7)
        throw Error("Incomplete translation");
      results.push({
        device,
        dtype,
        direction,
        elapsedMs: Math.round(performance.now() - started),
        text: output,
      });
    } finally {
      await worker.terminate();
    }
  }
}
await writeFile(
  "labs/transcriptor/results/translation-profiles.json",
  JSON.stringify({ ok: true, results }, null, 2),
);
console.log(JSON.stringify(results));
