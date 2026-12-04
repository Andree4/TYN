import fs from "node:fs";
const all = [];
for (const [direction, sha] of [
  ["en-es", "4b002a4c7edd54a7ced58877258b87f7efd3f892"],
  ["es-en", "eadfd7c658a9d8929ac3b8e996b68a68e2c7d480"],
]) {
  const response = await fetch(
    `https://huggingface.co/api/models/Xenova/opus-mt-${direction}/tree/${sha}/onnx`,
  );
  if (!response.ok) throw Error(String(response.status));
  const tree = await response.json();
  for (const path of [
    "onnx/encoder_model_quantized.onnx",
    "onnx/decoder_model_merged_quantized.onnx",
  ]) {
    const entry = tree.find((e) => e.path === path);
    if (!entry?.lfs?.oid) throw Error(path);
    all.push({
      path: `translation/${direction}/${path}`,
      url: `https://huggingface.co/Xenova/opus-mt-${direction}/resolve/${sha}/${path}`,
      bytes: entry.size,
      sha256: entry.lfs.oid,
    });
  }
}
fs.writeFileSync(
  "src/modules/transcriptor/main/components/translation-compact.ts",
  "// Quantized CPU variant; pinned upstream revisions.\nexport const compactTranslationFiles = " +
    JSON.stringify(all, null, 2) +
    ";\n",
);
console.log(all.map((x) => ({ path: x.path, bytes: x.bytes })));
