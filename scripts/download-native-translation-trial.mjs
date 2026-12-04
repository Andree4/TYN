import {readFile,mkdir,stat,rename} from 'node:fs/promises';
import {createReadStream,createWriteStream} from 'node:fs';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {createHash} from 'node:crypto';
const root='labs/transcriptor/native-translation-trial';const manifest=JSON.parse(await readFile(root+'/manifest.json','utf8'));
await mkdir(root,{recursive:true});
async function digest(path){const h=createHash('sha256');for await(const b of createReadStream(path))h.update(b);return h.digest('hex');}
for(const [name,file] of [['runtime.zip',manifest.candidates[0]],['model.gguf',manifest.model]]){
 const path=root+'/'+name;try{if((await stat(path)).size===file.bytes && await digest(path)===file.sha256){console.log(name+' verified');continue;}}catch{}
 const part=path+'.part';let offset=0;try{offset=(await stat(part)).size;}catch{}
 const response=await fetch(file.url,{headers:offset?{Range:'bytes='+offset+'-'}:{},signal:AbortSignal.timeout(600000)});
 if(!response.ok)throw Error('Download '+response.status);
 if(response.status!==206)offset=0;
 console.log('Downloading '+name+' from '+offset+' / '+file.bytes);
 await pipeline(Readable.fromWeb(response.body),createWriteStream(part,{flags:offset?'a':'w'}));
 if((await stat(part)).size!==file.bytes || await digest(part)!==file.sha256)throw Error('Integrity mismatch '+name);
 await rename(part,path);console.log(name+' verified');
}
