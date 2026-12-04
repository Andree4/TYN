// Hidden Electron integration. All ASR input is replaced by public WAV replay.
const {app,dialog}=require('electron'),fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..'),data=path.join(root,'labs/dynamic-live-integration');
fs.mkdirSync(data,{recursive:true});app.setAppPath(root);app.setPath('userData',data);
fs.writeFileSync(path.join(data,'platform-settings.json'),JSON.stringify({isComplete:true}));
function linkTree(source,target){fs.mkdirSync(target,{recursive:true});for(const entry of fs.readdirSync(source,{withFileTypes:true})){const from=path.join(source,entry.name),to=path.join(target,entry.name);if(entry.isDirectory())linkTree(from,to);else if(!fs.existsSync(to))fs.linkSync(from,to);}}
const componentRoot=path.join(data,'transcriptor/components');fs.mkdirSync(path.join(componentRoot,'asr'),{recursive:true});
const asr=path.join(componentRoot,'asr/nemotron.gguf');if(!fs.existsSync(asr))fs.linkSync(path.join(root,'resources/transcriptor/models/nemotron.gguf'),asr);
linkTree(path.join(root,'labs/transcriptor/components/translation-compact'),path.join(componentRoot,'translation-compact'));
let replay=false,modelLoads=0;const children=[];const originalSpawn=cp.spawn;
cp.spawn=function(executable,args,options){
 if(String(executable).endsWith('tyn-transcriptor.exe')&&args.includes('--model')){
  if(!args.includes('--dynamic'))throw Error('Unsafe integration input: expected managed dynamic replay');
  args=[...args,'--dynamic-file-output',path.join(root,'labs/transcriptor/samples/dynamic-bilingual.wav'),'--dynamic-file-mic',path.join(root,'labs/transcriptor/samples/es-reference.wav'),'--pace','1'];replay=true;
 }
 const child=originalSpawn.call(this,executable,args,options);
 if(String(executable).endsWith('tyn-transcriptor.exe')&&args.includes('--model')){children.push(child);let stderr='';child.stderr.on('data',b=>{stderr+=b;modelLoads=(stderr.match(/\[asr\] model=/g)??[]).length;});}
 return child;
};
dialog.showSaveDialog=async options=>({canceled:false,filePath:path.join(data,path.basename(options.defaultPath))});
async function exercise(){
 const api=window.tynAPI.workspace;await window.tynAPI.modules.activate('transcriptor');
 const sleep=()=>new Promise(r=>setTimeout(r,60));
 const until=async(predicate,label)=>{for(let i=0;i<1800;i++){const snapshot=await api.snapshot();if(snapshot.state.status==='error')throw Error(snapshot.state.error);if(predicate(snapshot))return snapshot;await sleep();}throw Error('Timeout: '+label);};
 const initial=await api.snapshot();
 await api.settings({...initial.state.settings,source:'system',includeMicrophone:false,sourceLanguage:'en-US',languageMode:'continuous',microphoneLanguageMode:'fixed',microphoneLanguage:'es-ES',translate:false,targetLanguage:'es',save:'both',display:'original',translationModel:'compact',translationDevice:'cpu',liveProfile:'throughput'});
 await api.start('persistent');
 let snapshot=await until(s=>s.segments.some(item=>item.final),'first original');
 const sessionId=snapshot.state.sessionId,first=snapshot.segments.find(item=>item.final);
 if(first.translation)throw Error('Unexpected automatic backfill');
 await api.settings({...snapshot.state.settings,translate:true,display:'both'});
 snapshot=await until(s=>s.segments.some(item=>item.final&&item.translation&&item.targetLanguage==='es'&&item.language.startsWith('en')),'English translation');
 const preserved=snapshot.segments.filter(item=>item.translation&&item.targetLanguage==='es').map(item=>({id:item.id,text:item.translation,target:item.targetLanguage}));
 await api.settings({...snapshot.state.settings,includeMicrophone:true});
 snapshot=await until(s=>s.segments.some(item=>item.source==='mic'&&item.text),'microphone original');
 await api.settings({...snapshot.state.settings,includeMicrophone:false});
 snapshot=await api.snapshot();
 const micAfterMute=snapshot.segments.filter(item=>item.source==='mic').map(item=>({id:item.id,text:item.text,end:item.end}));
 await api.settings({...snapshot.state.settings,targetLanguage:'en'});
 snapshot=await until(s=>s.segments.some(item=>item.final&&item.translation&&item.targetLanguage==='en'&&item.language.startsWith('es')&&item.source!=='mic'),'Spanish translation');
 for(const item of preserved){const now=snapshot.segments.find(current=>current.id===item.id);if(now.translation!==item.text||now.targetLanguage!==item.target)throw Error('Old translation was rewritten after destination change');}
 for(const item of snapshot.segments.filter(item=>item.source==='mic')){const frozen=micAfterMute.find(old=>old.id===item.id);if(!frozen||frozen.text!==item.text||frozen.end!==item.end)throw Error('Microphone words changed after mute');}
 if(snapshot.state.sessionId!==sessionId)throw Error('Settings restarted the session');
 await api.stop();snapshot=await api.snapshot();
 await api.translatePrevious();snapshot=await until(s=>!s.state.backfillActive,'explicit backfill');
 if(snapshot.segments.some(item=>item.final&&!item.translation))throw Error('Missing translations after backfill');
 const exported=await api.export({format:'json',content:'both'});
 const history=await api.history();if(!history.some(entry=>entry.id===sessionId))throw Error('Session was not saved');
 return {sessionId,exported,segments:snapshot.segments.length,targets:[...new Set(snapshot.segments.map(item=>item.targetLanguage))],languages:[...new Set(snapshot.segments.map(item=>item.language))],micSegments:snapshot.segments.filter(item=>item.source==='mic').length};
}
let tested=false;const deadline=setTimeout(()=>{console.error('Dynamic integration timeout');app.exit(1);},180000);
app.on('browser-window-created',(_event,win)=>{
 win.show=()=>{};win.focus=()=>{};if(win.getTitle()==='TYN · Abriendo'||tested)return;tested=true;
 win.webContents.once('did-finish-load',async()=>{
  try{
   const result=await win.webContents.executeJavaScript('('+exercise.toString()+')()');
   if(!replay||modelLoads!==1)throw Error('Replay/model ownership check failed');
   const Database=require('better-sqlite3'),db=new Database(path.join(data,'tyn-v2.db'),{readonly:true});
   const rows=db.prepare('SELECT speaker,language,target_language,metadata_json FROM transcript_segments WHERE session_id=?').all(result.sessionId);db.close();
   if(!rows.some(row=>row.speaker==='TÚ')||!rows.some(row=>row.target_language==='es')||!rows.some(row=>row.target_language==='en'))throw Error('Per-fragment metadata was not saved');
   fs.writeFileSync(path.join(data,'result.json'),JSON.stringify({ok:true,modelLoads,publicReplay:true,...result},null,2));
   console.log(JSON.stringify({ok:true,modelLoads,...result}));clearTimeout(deadline);app.quit();
  }catch(error){fs.writeFileSync(path.join(data,'result.json'),JSON.stringify({ok:false,error:String(error)},null,2));console.error(error);clearTimeout(deadline);app.exit(1);}
 });
});
require(path.join(root,'out/main/index.js'));
