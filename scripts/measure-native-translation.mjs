import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
import {createServer} from 'node:net';
import {randomUUID} from 'node:crypto';
import {writeFile,stat} from 'node:fs/promises';
const root=resolve('labs/transcriptor/native-translation-trial');
if((await stat(resolve(root,'model.gguf'))).size!==2489909760)throw Error('Verified trial model absent');
const socket=createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));
const key=randomUUID(),base='http://127.0.0.1:'+port;
const child=spawn(resolve(root,'runtime/llama-server.exe'),['-m',resolve(root,'model.gguf'),'-ngl','all','-c','1024','-np','1','-t','2','-tb','4','-fa','auto','--host','127.0.0.1','--port',String(port),'--api-key',key],{windowsHide:true});
let stderr='';child.stderr.on('data',b=>stderr=(stderr+b).slice(-64000));child.stdout.resume();
const started=performance.now(),metrics=[];
const gpu=spawn('nvidia-smi',['--query-gpu=utilization.gpu,memory.used','--format=csv,noheader,nounits','-lms','200'],{windowsHide:true});gpu.on('error',()=>{});gpu.stdout.on('data',b=>{for(const line of String(b).trim().split('\n')){const v=line.split(',').map(Number);if(v.length===2&&v.every(Number.isFinite))metrics.push({at:performance.now(),gpu:v[0],vramMB:v[1]});}});
const deadline=setTimeout(()=>child.kill(),180000),results=[];
const names={en:'English',es:'Spanish'};
const cases=[['en','es','The microphone is optional. We can read the original and the translation.'],['es','en','El micrófono es opcional. Podemos leer el original y la traducción.'],['es','en','No estoy diciendo que cierre el programa; solo quiero ocultar los subtítulos mientras sigue la transcripción.']];
try {
 let ready=false,lastHealth='';for(let i=0;i<900;i++){if(child.exitCode!==null)throw Error('Native process exited '+child.exitCode+': '+stderr.slice(-4000));try{const r=await fetch(base+'/health',{headers:{Authorization:'Bearer '+key}});if(r.ok){ready=true;break;}lastHealth=String(r.status)+': '+(await r.text()).slice(0,300);}catch(error){lastHealth=String(error.cause ?? error);}await new Promise(r=>setTimeout(r,100));}
 if(!ready)throw Error('Native startup timeout: '+lastHealth+' '+stderr.slice(-4000));const loadMs=Math.round(performance.now()-started);
 for(const [source,target,text] of cases){
  const prompt=`<start_of_turn>user\nYou are a professional ${names[source]} (${source}) to ${names[target]} (${target}) translator. Your goal is to accurately convey the meaning and nuances of the original ${names[source]} text while adhering to ${names[target]} grammar, vocabulary, and cultural sensitivities.\nProduce only the ${names[target]} translation, without any additional explanations or commentary. Please translate the following ${names[source]} text into ${names[target]}:\n\n\n${text}<end_of_turn>\n<start_of_turn>model\n`;
  const start=performance.now();let first=0,output='',buffer='',timings;
  const response=await fetch(base+'/completion',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify({prompt,temperature:0,n_predict:192,stream:true,cache_prompt:true,stop:['<end_of_turn>']})});if(!response.ok)throw Error(await response.text());
  const decoder=new TextDecoder();for await(const chunk of response.body){buffer+=decoder.decode(chunk,{stream:true});let split;while((split=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,split).trim();buffer=buffer.slice(split+1);if(!line.startsWith('data:'))continue;const raw=line.slice(5).trim();if(!raw||raw==='[DONE]')continue;const event=JSON.parse(raw);if(event.error)throw Error(JSON.stringify(event.error));if(event.content){if(!first&&event.content.trim())first=performance.now();output+=event.content;}if(event.timings)timings=event.timings;}}
  const end=performance.now(),m=metrics.filter(s=>s.at>=start&&s.at<=end);
  results.push({source,target,text,firstTextMs:Math.round(first-start),completeMs:Math.round(end-start),output:output.trim(),timings,gpuPeak:Math.max(0,...m.map(s=>s.gpu)),vramPeakMB:Math.max(0,...m.map(s=>s.vramMB))});
 }
 await writeFile(resolve(root,'result.json'),JSON.stringify({loadMs,results,stderr},null,2));console.log(JSON.stringify({loadMs,results}));
}finally{clearTimeout(deadline);child.kill();gpu.kill();}
