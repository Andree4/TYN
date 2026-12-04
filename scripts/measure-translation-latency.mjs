import {Worker} from 'node:worker_threads';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {spawn} from 'node:child_process';
import {writeFile} from 'node:fs/promises';
const require=createRequire(import.meta.url), samples=[];
const gpu=spawn('nvidia-smi',['--query-gpu=utilization.gpu,utilization.memory,memory.used','--format=csv,noheader,nounits','-lms','200'],{windowsHide:true});
gpu.on('error',()=>{});gpu.stdout.on('data',b=>{for(const line of String(b).trim().split('\n')){const values=line.split(',').map(Number);if(values.length===3&&values.every(Number.isFinite))samples.push({at:performance.now(),gpu:values[0],memoryController:values[1],vramMB:values[2]});}});
const results=[];
try {
 for(const [priority,profile] of [['shared','balanced'],['maximum','fast']]){
  const load=performance.now();const worker=new Worker(resolve('src/modules/transcriptor/main/translation/worker.mjs'),{workerData:{module:pathToFileURL(require.resolve('@huggingface/transformers')).href,model:resolve('labs/transcriptor/components/translation/en-es').replaceAll('\\','/'),device:'dml',dtype:'fp32',priority,profile}});
  let first=0,start=0;try{
   const output=await new Promise((accept,reject)=>{const timer=setTimeout(()=>reject(Error('Timeout')),90000);worker.on('error',reject);worker.on('message',m=>{if(m.type==='ready'){start=performance.now();worker.postMessage({id:1,text:'The microphone is optional. We can read the original and the translation.'});}else if(m.error){clearTimeout(timer);reject(Error(m.error));}else if(m.partial!==undefined){if(!first&&m.partial.trim())first=performance.now();}else if(m.id===1){clearTimeout(timer);accept(m.text);}});});
   const end=performance.now();const metrics=samples.filter(s=>s.at>=start&&s.at<=end);
   results.push({priority,profile,loadMs:Math.round(start-load),firstTextMs:Math.round(first-start),completeMs:Math.round(end-start),gpuSamples:metrics,output});
  }finally{await worker.terminate();}
 }
}finally{gpu.kill();}
await writeFile('labs/transcriptor/results/translation-latency.json',JSON.stringify({note:'Overall GPU samples may include other applications; not app-specific utilization.',results},null,2));
console.log(JSON.stringify(results.map(({gpuSamples,...r})=>({...r,gpuPeak:Math.max(0,...gpuSamples.map(s=>s.gpu)),vramPeakMB:Math.max(0,...gpuSamples.map(s=>s.vramMB))}))));
