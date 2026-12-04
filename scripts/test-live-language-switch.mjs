import {spawn,spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
const folder=resolve('labs/transcriptor/samples'),out=resolve(folder,'dynamic-bilingual.wav');
const ffmpeg=resolve('resources/transcriptor/bin/ffmpeg.exe');
const args=['-hide_banner','-v','error','-y','-i',resolve(folder,'shared-inputs.wav'),'-i',resolve(folder,'es-reference.wav'),'-filter_complex','[0:a]atrim=0:12,asetpts=PTS-STARTPTS,apad=pad_dur=1.5[e];[1:a]asetpts=PTS-STARTPTS,apad=pad_dur=1.5[s1];[1:a]asetpts=PTS-STARTPTS,apad=pad_dur=1.5[s2];[e][s1][s2]concat=n=3:v=0:a=1[a]','-map','[a]','-ac','1','-ar','16000','-c:a','pcm_s16le',out];
if(spawnSync(ffmpeg,args,{windowsHide:true}).status!==0)throw new Error('Public bilingual fixture decode failed');
const child=spawn(resolve('resources/transcriptor/bin/tyn-transcriptor.exe'),['--model',resolve('resources/transcriptor/models/nemotron.gguf'),'--language','auto','--context','13','--dynamic','1','--source','system','--dynamic-file-output',out,'--pace','1','--managed','1'],{windowsHide:true});
const started=Date.now(),segments=[];let errors='',warmupMs=0,modelLoads=0,stop=false;const states=[];
child.stdin.on('error',()=>{});child.stderr.on('data',b=>{errors=(errors+b).slice(-16000);});
const lines=createInterface({input:child.stdout});lines.on('line',line=>{
 const e=JSON.parse(line);
 if(e.type==='ready'){warmupMs=Date.now()-started;child.stdin.write('input\toutput\tsystem\t\t0\tauto\tcontinuous\t1\n');}
 if(e.type==='segment')segments.push({...e,at:Date.now()-started});
 if(e.type==='input-state'){states.push(e);if(e.status==='off'&&!stop){stop=true;child.stdin.write('stop\n');}}
});
const timer=setTimeout(()=>child.kill(),120000);
child.once('close',code=>{
 clearTimeout(timer);lines.close();modelLoads=(errors.match(/\[asr\] model=/g)??[]).length;
 const finals=segments.filter(e=>!e.isPartial);
 const languages=[...new Set(finals.map(e=>e.language))];
 const ok=code===0&&languages.some(l=>l.startsWith('en'))&&languages.some(l=>l.startsWith('es'))&&modelLoads===1;
 mkdirSync('labs/transcriptor/results',{recursive:true});writeFileSync('labs/transcriptor/results/live-language-switch.json',JSON.stringify({ok,code,warmupMs,modelLoads,languages,finals,states,stderr:errors},null,2));
 console.log(JSON.stringify({ok,code,warmupMs,modelLoads,languages,finals:finals.length}));process.exitCode=ok?0:1;
});
