import {open,writeFile} from 'node:fs/promises';
const root='labs/transcriptor/native-translation-trial';
let f;try{f=await open(root+'/model.gguf','r');}catch{f=await open(root+'/model.gguf.part','r');}
const bytes=Buffer.alloc(32*1024*1024);await f.read(bytes,0,bytes.length,0);await f.close();let at=24;
const u32=()=>{const v=bytes.readUInt32LE(at);at+=4;return v;};
const u64=()=>{const v=Number(bytes.readBigUInt64LE(at));at+=8;return v;};
const str=()=>{const size=u64();const value=bytes.toString('utf8',at,at+size);at+=size;return value;};
function skip(type){if(type===8){const length=u64();at+=length;return;}if(type===9){const inner=u32(),n=u64();for(let i=0;i<n;i++)skip(inner);return;}const sizes={0:1,1:1,2:2,3:2,4:4,5:4,6:4,7:1,10:8,11:8,12:8};if(!sizes[type])throw Error('Unknown GGUF type '+type);at+=sizes[type];}
const count=Number(bytes.readBigUInt64LE(16));
for(let i=0;i<count;i++){const key=str(),type=u32();if(key==='tokenizer.chat_template'){if(type!==8)throw Error('Unexpected template type');const template=str();await writeFile(root+'/chat-template.jinja',template);console.log(template.slice(-7500));break;}skip(type);}
