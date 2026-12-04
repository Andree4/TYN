import {spawn,spawnSync} from 'node:child_process';
import {createInterface} from 'node:readline';
import {resolve} from 'node:path';
import {writeFile,mkdir} from 'node:fs/promises';
const source=process.argv[2]||'process';
const sample=resolve('labs/transcriptor/samples/en-two-cities.wav');
let player,competitor;
if(source==='process'){
 player=spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command',`$sound = New-Object System.Media.SoundPlayer '${sample.replaceAll("'","''")}'; Start-Sleep -Seconds 8; $sound.PlaySync(); Start-Sleep -Seconds 20;`],{windowsHide:true,stdio:'ignore'});
 competitor=spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command',`Add-Type -AssemblyName System.Speech; $voice=New-Object System.Speech.Synthesis.SpeechSynthesizer; Start-Sleep -Seconds 8; for($i=0;$i -lt 6;$i++){ $voice.Speak('Bananas and purple elephants are dancing in the kitchen.'); Start-Sleep -Seconds 3; }`],{windowsHide:true,stdio:'ignore'});
}
const started=performance.now();let listening=0,first=0;const segments=[];let stderr='';let maxMemory=0;
const gpuArgs=['--query-gpu=memory.used','--format=csv,noheader,nounits'];
const baselineVram=Number(spawnSync('nvidia-smi',gpuArgs,{windowsHide:true,encoding:'utf8'}).stdout?.trim())||0;
let maxVram=baselineVram;
const args=['--model',resolve('resources/transcriptor/models/nemotron.gguf'),'--language','en-US','--source',source];
if(player)args.push('--pid',String(player.pid));
const engine=spawn(resolve('resources/transcriptor/bin/tyn-transcriptor.exe'),args,{windowsHide:true});
engine.stdin.on('error',()=>{});
const lines=createInterface({input:engine.stdout});
lines.on('line',line=>{
 const event=JSON.parse(line);
 if(event.type==='listening'){listening=performance.now()-started;console.log('Listening',listening);}
 if(event.type==='segment'){if(!first)first=performance.now()-started;segments.push({...event,wallTime:performance.now()-started});}
 if(event.type==='error')console.log(event);
});
engine.stderr.on('data',b=>stderr=(stderr+b).slice(-16000));
const timer=setTimeout(()=>engine.stdin.write('stop\n'),source==='process'?60000:12000);
const killer=setTimeout(()=>engine.kill(),85000);
const monitor=setInterval(()=>{
 const query=spawn('powershell.exe',['-NoProfile','-Command',`(Get-Process -Id ${engine.pid} -ErrorAction SilentlyContinue).WorkingSet64`],{windowsHide:true});
 let value='';query.stdout.on('data',b=>value+=b);query.on('close',()=>{maxMemory=Math.max(maxMemory,Number(value.trim())||0);});
 const gpu=spawn('nvidia-smi',gpuArgs,{windowsHide:true});let vram='';gpu.on('error',()=>{});gpu.stdout.on('data',b=>vram+=b);gpu.on('close',()=>{maxVram=Math.max(maxVram,Number(vram.trim())||0);});
},5000);
engine.on('close',async code=>{
 clearTimeout(timer);clearTimeout(killer);clearInterval(monitor);player?.kill();competitor?.kill();
 const isolated=!segments.some(s=>/banana|purple|elephant|kitchen/i.test(s.text));
 const result={code,source,isolated,listeningMs:listening,firstPartialMs:first,elapsedMs:performance.now()-started,maxWorkingSetBytes:maxMemory,baselineVramMiB:baselineVram,maxVramMiB:maxVram,segments,stderr};
 await mkdir('labs/transcriptor/results',{recursive:true});await writeFile(`labs/transcriptor/results/live-${source}.json`,JSON.stringify(result,null,2));
 console.log(JSON.stringify({...result,segments:segments.length,stderr:stderr.slice(-1000)}));
 if(code!==0||(source==='process'&&(!isolated||!segments.some(s=>!s.isPartial))))process.exitCode=1;
});
