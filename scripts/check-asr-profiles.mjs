import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {writeFile} from 'node:fs/promises';
const results=[];
for(const context of ['3','13']) {
 const started=performance.now();
 const r=spawnSync(resolve('resources/transcriptor/bin/tyn-transcriptor.exe'),['--model',resolve('resources/transcriptor/models/nemotron.gguf'),'--language','en-US','--context',context,'--file',resolve('labs/transcriptor/samples/shared-inputs.wav')],{windowsHide:true,timeout:90000,encoding:'utf8'});
 const events=r.stdout.split(/\r?\n/).filter(Boolean).map(line=>JSON.parse(line));
 const text=events.filter(e=>e.type==='segment'&&!e.isPartial).map(e=>e.text).join(' ');
 if(r.status!==0 || !/season|spring|winter/i.test(text))throw Error(JSON.stringify({context,status:r.status,error:r.error?.message,events,stderr:r.stderr}));
 results.push({context,elapsedMs:Math.round(performance.now()-started),text,backend:r.stderr});
}
await writeFile('labs/transcriptor/results/asr-profiles.json',JSON.stringify({ok:true,results},null,2));console.log(JSON.stringify(results));
