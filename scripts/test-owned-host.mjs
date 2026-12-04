import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
import {writeFile} from 'node:fs/promises';
const results=[];
for(const mode of ['stdin-eof','host-crash']){
 const host=spawn(resolve('resources/transcriptor/bin/tyn-owned-process.exe'),[process.execPath,'-e','process.stdout.write(JSON.stringify({pid:process.pid})+"\\n");setInterval(()=>{},1000)'],{windowsHide:true});
 let pid,output='';const stopped=new Promise(r=>host.once('close',r));
 host.stdout.on('data',b=>{output+=b;try{pid=JSON.parse(output.trim()).pid;}catch{}});
 for(let i=0;i<100&&!pid;i++){if(host.exitCode!==null)break;await new Promise(r=>setTimeout(r,50));}
 if(!pid){host.kill();throw Error('Owned child did not initialize: '+host.exitCode+' '+output);}
 if(mode==='stdin-eof')host.stdin.end();else host.kill();
 await stopped;
 let alive=true;for(let i=0;i<100;i++){try{process.kill(pid,0);}catch(error){if(error.code==='ESRCH'){alive=false;break;}throw error;}await new Promise(r=>setTimeout(r,50));}
 if(alive){process.kill(pid);throw Error('Owned child remained after '+mode);}
 results.push({mode,ok:true});
}
await writeFile('labs/transcriptor/results/owned-host.json',JSON.stringify({ok:true,results},null,2));console.log(JSON.stringify(results));
