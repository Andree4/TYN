import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
const definitions = [];
for (const direction of ['en-es','es-en']) {
 const repo = `Xenova/opus-mt-${direction}`;
 const meta = await (await fetch(`https://huggingface.co/api/models/${repo}`)).json();
 const tree = await (await fetch(`https://huggingface.co/api/models/${repo}/tree/${meta.sha}?recursive=true`)).json();
 const files = [];
 for (const name of ['config.json','generation_config.json','tokenizer.json','tokenizer_config.json','onnx/encoder_model.onnx','onnx/decoder_model_merged.onnx']) {
  const entry = tree.find(x => x.path === name); if (!entry) throw new Error(name);
  const url = `https://huggingface.co/${repo}/resolve/${meta.sha}/${name}`;
  const sha256 = entry.lfs?.oid ?? createHash('sha256').update(Buffer.from(await (await fetch(url)).arrayBuffer())).digest('hex');
  files.push({path:`translation/${direction}/${name}`,url,bytes:entry.size,sha256});
 }
 definitions.push({id:`translation-${direction}`,name:`Traducción ${direction} · GPU`,license:'Apache-2.0 · OPUS-MT',files});
}
await mkdir('src/modules/transcriptor/main/components',{recursive:true});
await writeFile('src/modules/transcriptor/main/components/translation-assets.ts',`// Pinned upstream revisions and SHA-256. Regenerate with scripts/pin-translator.mjs.\nexport const translationAssets = ${JSON.stringify(definitions,null,2)};\n`);
console.log(definitions.map(d=>({id:d.id,bytes:d.files.reduce((a,f)=>a+f.bytes,0)})));
