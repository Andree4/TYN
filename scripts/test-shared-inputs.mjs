import {spawn,spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {createInterface} from 'node:readline';
import {mkdir,writeFile} from 'node:fs/promises';
const bin=resolve('resources/transcriptor/bin');const sample=resolve('labs/transcriptor/samples/shared-inputs.wav');
const decode=spawnSync(resolve(bin,'ffmpeg.exe'),['-hide_banner','-v','error','-y','-i',resolve('labs/transcriptor/samples/en-two-cities.wav'),'-ss','12','-t','16','-ac','1','-ar','16000','-c:a','pcm_s16le',sample],{windowsHide:true});if(decode.status!==0)throw new Error('Reference decode failed');
const started=performance.now();const child=spawn(resolve(bin,'tyn-transcriptor.exe'),['--model',resolve('resources/transcriptor/models/nemotron.gguf'),'--language','en-US','--file',sample,'--also-file',sample,'--managed','1'],{windowsHide:true});
let stderr='';const finals=[];const lines=createInterface({input:child.stdout});lines.on('line',line=>{const e=JSON.parse(line);if(e.type==='segment'&&!e.isPartial)finals.push(e);if(e.type==='error')console.log(e);});child.stderr.on('data',b=>stderr=(stderr+b).slice(-16000));child.stdin.on('error',()=>{});const timer=setTimeout(()=>child.kill(),90000);
child.on('close',async code=>{clearTimeout(timer);const result={ok:code===0&&new Set(finals.map(s=>s.source)).size===2,code,elapsedMs:performance.now()-started,modelLoads:(stderr.match(/\[asr\] model=/g)??[]).length,finals,stderr};await mkdir('labs/transcriptor/results',{recursive:true});await writeFile('labs/transcriptor/results/shared-inputs.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));if(!result.ok||result.modelLoads!==1)process.exitCode=1;});
