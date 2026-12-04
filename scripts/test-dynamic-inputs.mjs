import {spawn,spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
const root=resolve('.'),bin=resolve('resources/transcriptor/bin/tyn-transcriptor.exe');
const sample=resolve('labs/transcriptor/samples/dynamic-output.wav');
const decoded=spawnSync(resolve('resources/transcriptor/bin/ffmpeg.exe'),['-hide_banner','-v','error','-y','-stream_loop','2','-i',resolve('labs/transcriptor/samples/shared-inputs.wav'),'-t','48','-ac','1','-ar','16000','-c:a','pcm_s16le',sample],{windowsHide:true});if(decoded.status!==0)throw new Error('Public fixture decode failed');
const child=spawn(bin,['--model',resolve('resources/transcriptor/models/nemotron.gguf'),'--language','en-US','--context','13','--dynamic','1','--source','system','--dynamic-file-output',sample,'--dynamic-file-mic',resolve('labs/transcriptor/samples/es-reference.wav'),'--pace','1','--managed','1'],{windowsHide:true});
const started=Date.now();let stderr='',modelReady=0,muted=false,leak=false,stopped=false;
const events=[],timers=[];
let actions=false,outputDone=false,micDone=false;
const send=(id,source,language,mode,version)=>{if(!stopped)child.stdin.write(['input',id,source,'','0',language,mode,String(version)].join('\t')+'\n');};
const schedule=(ms,fn)=>timers.push(setTimeout(fn,ms));
child.stdin.on('error',()=>{});child.stderr.on('data',b=>stderr=(stderr+b).slice(-16000));
const lines=createInterface({input:child.stdout});
lines.on('line',line=>{
 const e=JSON.parse(line);events.push({...e,at:Date.now()-started});
 if(e.type==='ready'){
  modelReady++;send('output','system',process.env.TYN_AUTO_TEST?'auto':'en-US',process.env.TYN_AUTO_TEST?'continuous':'fixed',1);send('mic','off','es-ES','fixed',1);
 }
 if(e.type==='segment'&&e.inputId==='output'&&!actions){
  actions=true;send('mic','mic','es-ES','fixed',2);
  schedule(2500,()=>send('mic','off','es-ES','fixed',3));
  schedule(4500,()=>{muted=false;send('mic','mic','es-ES','fixed',4);});
  schedule(6000,()=>send('output','system','en-US','fixed',5));
 }
 if(e.type==='input-state'&&e.status==='off'&&e.inputId==='output'&&e.configurationVersion===5)outputDone=true;
 if(e.type==='input-state'&&e.status==='off'&&e.inputId==='mic'&&e.configurationVersion===4)micDone=true;
 if(outputDone&&micDone&&!stopped){stopped=true;child.stdin.write('stop\n');}
 if(e.type==='input-state'&&e.inputId==='mic'&&e.configurationVersion===3&&e.status==='off')muted=true;
 if(e.type==='segment'&&e.inputId==='mic'&&muted)leak=true;
});
const deadline=setTimeout(()=>{stopped=true;child.kill();},120000);
child.once('close',code=>{
 clearTimeout(deadline);for(const timer of timers)clearTimeout(timer);lines.close();
 const finals=events.filter(e=>e.type==='segment'&&!e.isPartial);
 const off=events.find(e=>e.type==='input-state'&&e.inputId==='mic'&&e.configurationVersion===3&&e.status==='off');
 const continued=!!off&&events.some(e=>e.type==='segment'&&e.inputId==='output'&&e.at>off.at);
 const languages=[...new Set(finals.map(e=>e.inputId+':'+e.language))];
 const modelLoads=(stderr.match(/\[asr\] model=/g)??[]).length;
 const unique=new Set(finals.map(e=>e.source+':'+e.id)).size===finals.length;
 const ok=code===0&&modelReady===1&&modelLoads===1&&continued&&!leak&&unique&&finals.some(e=>e.inputId==='mic')&&finals.some(e=>e.inputId==='output'&&e.configurationVersion===5);
 const result={ok,code,modelReady,modelLoads,continued,leak,unique,languages,finals,events:events.filter(e=>e.type!=='segment'),stderr};
 mkdirSync('labs/transcriptor/results',{recursive:true});writeFileSync('labs/transcriptor/results/dynamic-inputs.json',JSON.stringify(result,null,2));
 console.log(JSON.stringify({ok,code,modelReady,modelLoads,continued,leak,unique,languages,finals:finals.length}));process.exitCode=ok?0:1;
});
