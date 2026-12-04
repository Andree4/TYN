import { copyFileSync,existsSync,mkdirSync } from 'node:fs';
mkdirSync('out/main',{recursive:true});
copyFileSync('src/modules/transcriptor/main/translation/worker.mjs','out/main/translation-worker.mjs');
for(const file of ['tyn-transcriptor.exe','ffmpeg.exe','nemo-speech.exe']){
 if(!existsSync(`resources/transcriptor/bin/${file}`))throw new Error(`Falta runtime nativo: ${file}`);
}
