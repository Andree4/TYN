import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
import {writeFileSync} from 'node:fs';
const results=[];
for(const [file,expected] of [['en-two-cities.wav','en'],['es-reference.wav','es']]){
 const result=await new Promise((accept,reject)=>{
  const child=spawn(resolve('resources/transcriptor/bin/tyn-transcriptor.exe'),['--model',resolve('resources/transcriptor/models/nemotron.gguf'),'--language','auto','--context','13','--file',resolve('labs/transcriptor/samples',file)],{windowsHide:true});
  let output='',errors='';const timer=setTimeout(()=>{child.kill();reject(new Error('Language test timed out'));},120000);
  child.stdout.on('data',b=>output+=b);child.stderr.on('data',b=>errors=(errors+b).slice(-2000));child.once('error',reject);
  child.once('close',code=>{clearTimeout(timer);if(code!==0)return reject(new Error(errors||output));
   const segments=output.split(/\r?\n/).filter(Boolean).map(line=>JSON.parse(line)).filter(e=>e.type==='segment'&&!e.isPartial);
   const languages=[...new Set(segments.map(s=>s.language))];accept({file,expected,languages,segments:segments.length,ok:segments.length>0&&languages.every(l=>l.startsWith(expected))});});
 });results.push(result);console.log(JSON.stringify(result));
}
writeFileSync('labs/transcriptor/results/file-language-detection.json',JSON.stringify(results,null,2));
if(results.some(r=>!r.ok))process.exitCode=1;
