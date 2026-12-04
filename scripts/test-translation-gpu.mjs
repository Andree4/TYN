import { Worker } from 'node:worker_threads';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const direction=process.argv[2]||'es-en';
const worker=new Worker(resolve('src/modules/transcriptor/main/translation/worker.mjs'),{workerData:{model:resolve(`labs/transcriptor/components/translation/${direction}`).replaceAll('\\','/'),module:pathToFileURL(require.resolve('@huggingface/transformers')).href}});
const timer=setTimeout(()=>{console.error('Translation timed out');worker.terminate();process.exitCode=1;},120000);
worker.on('error',e=>{console.error(e);clearTimeout(timer);process.exitCode=1;});
worker.on('message',async message=>{
 console.log(JSON.stringify(message));
 if(message.type==='ready')worker.postMessage({id:1,text:direction==='es-en'?'Hola, esta es una prueba de traducción local. Quiero leer los subtítulos en mi computadora.':'Hello, this is a local translation test. I want to read subtitles on my computer.'});
 else{clearTimeout(timer);await worker.terminate();if(message.error)process.exitCode=1;}
});
