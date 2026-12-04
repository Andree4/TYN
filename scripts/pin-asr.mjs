import { readFile,writeFile } from 'node:fs/promises';
const repo='nvidia/nemotron-3.5-asr-streaming-0.6b';
const meta=await (await fetch(`https://huggingface.co/api/models/${repo}`)).json();
const tree=await (await fetch(`https://huggingface.co/api/models/${repo}/tree/${meta.sha}?recursive=true`)).json();
const file=tree.find(f=>f.path==='nemotron-3.5-asr-streaming-0.6b.q8_0.gguf');
console.log({revision:meta.sha,file});
const path='src/modules/transcriptor/main/components/assets.ts';
let text=await readFile(path,'utf8');
text=text.replace(/bytes:742090464,sha256:'[^']+'/,`bytes:${file.size},sha256:'${file.lfs.oid}'`)
 .replace(/https:\/\/huggingface.co\/nvidia\/[^']+/,`https://huggingface.co/${repo}/resolve/${meta.sha}/${file.path}`);
await writeFile(path,text);
