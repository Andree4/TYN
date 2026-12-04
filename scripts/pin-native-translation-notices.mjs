import {readFile,writeFile} from 'node:fs/promises';
const manifest=JSON.parse(await readFile('labs/transcriptor/native-translation-trial/manifest.json','utf8'));
const runtime=manifest.candidates[0];
for(const [url,path] of [
 [`https://raw.githubusercontent.com/ggml-org/llama.cpp/${runtime.tag}/LICENSE`,'resources/transcriptor/licenses/llama-cpp-advanced-LICENSE.txt'],
 ['https://ai.google.dev/gemma/terms','resources/transcriptor/licenses/Google-Gemma-Terms.html'],
]){const response=await fetch(url);if(!response.ok)throw Error(String(response.status));await writeFile(path,await response.text());}
await writeFile('resources/transcriptor/licenses/advanced-runtime-manifest.json',JSON.stringify({runtime,model:manifest.model},null,2));
console.log('Pinned native runtime notice and Google Gemma terms saved.');
