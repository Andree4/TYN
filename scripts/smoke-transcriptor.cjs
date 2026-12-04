// Real engine/IPC/DB/translation test with public reference audio and isolated data.
const {app,dialog}=require('electron');
const path=require('node:path');const fs=require('node:fs');
const root=path.resolve(__dirname,'..');const data=path.resolve(process.env.TYN_SMOKE_DATA || path.join(root,'labs','ux-integration'));
fs.mkdirSync(data,{recursive:true});
const advanced=process.env.TYN_ADVANCED_SMOKE==='1';
const packaged=process.env.TYN_PACKAGED_SMOKE==='1';
const appRoot=packaged?path.join(root,'dist/win-unpacked/resources/app.asar'):root;
if(packaged){Object.defineProperty(app,'isPackaged',{value:true});Object.defineProperty(process,'resourcesPath',{value:path.join(root,'dist/win-unpacked/resources')});}
app.setAppPath(appRoot);app.setPath('userData',data);
const componentRoot=path.join(data,'transcriptor/components');
fs.mkdirSync(path.join(componentRoot,'asr'),{recursive:true});
const target=path.join(componentRoot,'asr/nemotron.gguf');
if(!fs.existsSync(target))fs.copyFileSync(path.join(root,'resources/transcriptor/models/nemotron.gguf'),target);
for(const direction of ['en-es','es-en']){
 const destination=path.join(componentRoot,'translation',direction);
 if(!fs.existsSync(destination))fs.cpSync(path.join(root,'labs/transcriptor/components/translation',direction),destination,{recursive:true});
}
if(advanced){const target=path.join(componentRoot,'translation-advanced','translategemma.gguf');fs.mkdirSync(path.dirname(target),{recursive:true});if(!fs.existsSync(target))fs.linkSync(path.join(root,'labs/transcriptor/native-translation-trial/model.gguf'),target);const info=fs.statSync(target);fs.writeFileSync(target+'.verified.json',JSON.stringify({sha256:'81200d03e843d2ec1ece6eeafe7d13cb6e5211e1fcd336ade55790b683a08330',mtimeMs:info.mtimeMs}));}
const exportPath=path.join(data,'export-both.srt');dialog.showSaveDialog=async options=>({canceled:false,filePath:options.defaultPath.endsWith('.srt')?exportPath:path.join(data,options.defaultPath)});
let tested=false;const deadline=setTimeout(()=>{console.error('Integration timeout');app.exit(1);},180000);
app.on('browser-window-created',(_event,win)=>{
 win.show=()=>{};win.focus=()=>{};if(win.getTitle() === "TYN · Abriendo")return;if(tested)return;tested=true;
 win.webContents.once('did-finish-load',async()=>{
  try{
   const result=await win.webContents.executeJavaScript(`(async()=>{
    const api=window.tynAPI.workspace;await window.tynAPI.modules.activate('transcriptor');
    let streamingTranslations=0;const unsubscribe=api.onEvent(event=>{if(event.type==='segment' && event.segment.translationPreview && !event.segment.translation)streamingTranslations++;});
    const initial=await api.snapshot();if(initial.state.components.filter(c=>['asr','translation'].includes(c.id)).some(c=>c.status!=='ready'))throw new Error('Components not ready');
    await api.settings({...initial.state.settings,sourceLanguage:'en-US',translate:true,targetLanguage:'es',display:'both',save:'both',exportContent:'both',...${advanced?"{translationModel:'advanced',translationDevice:'vulkan',liveProfile:'throughput'}":'{}'}});
    await api.addFiles([${JSON.stringify(path.join(root,'labs/transcriptor/samples/en-two-cities.wav'))}]);
    await api.runFiles();
    let snapshot;
    for(let i=0;i<1500;i++){
     snapshot=await api.snapshot();if(snapshot.state.status==='error'||['completed','error','cancelled'].includes(snapshot.state.jobs[0]?.status))break;
     await new Promise(resolve=>setTimeout(resolve,100));
    }
    if(!streamingTranslations)throw new Error('No streamed translation received');
    const job=snapshot.state.jobs[0];if(job.status!=='completed')throw new Error(JSON.stringify(snapshot.state));
    const items=await api.openSession(job.sessionId);
    if(!items.length||items.some(s=>s.final&&!s.translation))throw new Error('Missing translations');
    if(!items.map(s=>s.text).join(' ').toLowerCase().includes('times'))throw new Error('ASR reference mismatch');
    const exported=await api.export({sessionId:job.sessionId,format:'srt',content:'both'});
    const originalExport=await api.export({sessionId:job.sessionId,format:'txt',content:'original'});
    const translationExport=await api.export({sessionId:job.sessionId,format:'json',content:'translation'});
    const sessions=await api.history('en-two-cities');if(!sessions.some(s=>s.id===job.sessionId))throw new Error('Persistence failed');
    await api.removeJob(job.id);
    await api.addFiles([${JSON.stringify(path.join(root,'labs/transcriptor/samples/en-two-cities.wav'))}]);
    await api.runFiles();
    let cancelSnapshot;
    for(let i=0;i<300;i++){
     cancelSnapshot=await api.snapshot();if(cancelSnapshot.state.status==='error')throw new Error(cancelSnapshot.state.error);
     if(cancelSnapshot.state.jobs[0]?.status==='transcribing')break;
     await new Promise(resolve=>setTimeout(resolve,50));
    }
    const cancelledId=cancelSnapshot.state.jobs[0].id;await api.cancelJob(cancelledId);
    for(let i=0;i<300;i++){
     cancelSnapshot=await api.snapshot();if(cancelSnapshot.state.jobs[0]?.status==='cancelled')break;
     await new Promise(resolve=>setTimeout(resolve,50));
    }
    if(cancelSnapshot.state.jobs[0]?.status!=='cancelled')throw new Error('Cancellation failed');
    unsubscribe();return {streamingTranslations,job,segments:items.length,first:items[0],exported,originalExport,translationExport,cancellation:true,cancelledId,gpu:JSON.parse(snapshot.state.gpu).devices[0]};
   })()`);
   if(!fs.readFileSync(exportPath,'utf8').includes('-->'))throw new Error('Export missing');
   if(!fs.readFileSync(result.originalExport,'utf8').includes(result.first.text)||fs.readFileSync(result.originalExport,'utf8').includes(result.first.translation))throw new Error('Original-only export mismatch');
   const translated=JSON.parse(fs.readFileSync(result.translationExport,'utf8'));if(translated[0].translatedText!==result.first.translation||'originalText' in translated[0])throw new Error('Translation-only export mismatch');
   if(fs.existsSync(path.join(data,'transcriptor',result.cancelledId+'.wav')))throw new Error('Temporary audio leaked');
   fs.writeFileSync(path.join(data,'result.json'),JSON.stringify({ok:true,packaged,...result},null,2));console.log('INTEGRATION PASSED '+JSON.stringify(result));clearTimeout(deadline);app.quit();
  }catch(error){console.error(error);fs.writeFileSync(path.join(data,'result.json'),JSON.stringify({ok:false,error:String(error)}));clearTimeout(deadline);app.exit(1);}
 });
});
require(path.join(appRoot,'out/main/index.js'));
