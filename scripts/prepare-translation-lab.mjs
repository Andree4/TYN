import { readFile,mkdir,writeFile,stat } from 'node:fs/promises';
import { createWriteStream,createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { dirname,join } from 'node:path';
const text=await readFile('src/modules/transcriptor/main/components/translation-assets.ts','utf8');
const definitions=JSON.parse(text.slice(text.indexOf('=')+1).trim().replace(/;$/,''));
for(const definition of definitions){for(const file of definition.files){
 const path=join('labs/transcriptor/components',file.path);await mkdir(dirname(path),{recursive:true});
 if(await stat(path).then(s=>s.size===file.bytes).catch(()=>false))continue;
 const response=await fetch(file.url);if(!response.ok)throw new Error(`HTTP ${response.status}`);
 await pipeline(Readable.fromWeb(response.body),createWriteStream(path));
 const hash=createHash('sha256');for await(const chunk of createReadStream(path))hash.update(chunk);
 if(hash.digest('hex')!==file.sha256)throw new Error(`Hash ${path}`);console.log('Verified',path);
}}
await writeFile('labs/transcriptor/components/ready.txt',new Date().toISOString());
