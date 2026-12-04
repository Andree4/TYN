// Hidden, isolated instance. Uses only a public audio file; never records devices.
const {app,BrowserWindow}=require('electron');
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..'), data=path.join(root,'labs','dynamic-shutdown-integration');
fs.mkdirSync(data,{recursive:true});
app.setAppPath(root);app.setPath('userData',data);
const modelRoot=path.join(data,'transcriptor/components/asr');fs.mkdirSync(modelRoot,{recursive:true});
const model=path.join(modelRoot,'nemotron.gguf');if(!fs.existsSync(model))fs.copyFileSync(path.join(root,'resources/transcriptor/models/nemotron.gguf'),model);
fs.writeFileSync(path.join(data,'platform-settings.json'),JSON.stringify({isComplete:true}));
const owned=[];const spawn=cp.spawn;cp.spawn=function(executable,args,options){if(String(executable).endsWith('tyn-transcriptor.exe') && args.includes('--model')){if(!args.includes('--dynamic'))throw Error('Expected dynamic public replay');args=[...args,'--dynamic-file-output',path.join(root,'labs/transcriptor/samples/dynamic-output.wav'),'--dynamic-file-mic',path.join(root,'labs/transcriptor/samples/es-reference.wav'),'--pace','1'];}const child=spawn.call(this,executable,args,options);if(String(executable).endsWith('tyn-transcriptor.exe') && args.includes('--model'))owned.push(child);return child;};
let primary,success=false,reported=false,stage="startup",failure;
const resultFile=path.join(data,'result.json');
const deadline=setTimeout(()=>{fs.writeFileSync(resultFile,JSON.stringify({ok:false,error:'Shutdown timeout',stage}));app.exit(1);},60000);
app.on('browser-window-created',(_event,win)=>{
 win.show=()=>{};win.focus=()=>{};if(win.getTitle() === "TYN · Abriendo")return;
 if(primary)return;primary=win;
 win.webContents.once('did-finish-load',async()=>{
  try {
   stage="module-settings-and-overlay";
   await win.webContents.executeJavaScript(`(async()=>{
    await window.tynAPI.modules.activate('transcriptor');
    const api=window.tynAPI.workspace, initial=await api.snapshot();
    await api.settings({...initial.state.settings,source:'system',includeMicrophone:true,translate:false,display:'original',save:'none'});
    await window.tynAPI.overlay.open();
   })()`);
   stage="overlay-sync";
   let overlay;for(let i=0;i<100;i++){overlay=BrowserWindow.getAllWindows().find(w=>w!==win && w.webContents.getURL().includes("#overlay"));if(overlay)break;await new Promise(r=>setTimeout(r,50));}if(!overlay)throw Error('Overlay not created');
   // Hiding from the overlay must reach the other renderer as well as state().
   await win.webContents.executeJavaScript(`window.__overlayEvents=[];window.tynAPI.overlay.onStateChanged(s=>window.__overlayEvents.push(s));true;`);
   if(overlay.webContents.isLoadingMainFrame())await new Promise(r=>overlay.webContents.once("did-finish-load",r));
   await overlay.webContents.executeJavaScript('window.tynAPI.overlay.close()');
   const hidden=await win.webContents.executeJavaScript('(async()=>({state:await window.tynAPI.overlay.state(),events:window.__overlayEvents}))()');
   if(hidden.state.visible || !hidden.events.some(s=>s.visible===false))throw Error('Overlay hide did not synchronize');
   await win.webContents.executeJavaScript(`(async()=>{await window.tynAPI.overlay.open();await window.tynAPI.workspace.start('persistent');})()`);
   stage="engine-start";
   for(let i=0;i<300 && !owned.length;i++)await new Promise(r=>setTimeout(r,50));
   if(!owned.length)throw Error('No active owned engine');
   for(let i=0;i<600;i++){const ready=await win.webContents.executeJavaScript('(async()=>{const s=await window.tynAPI.workspace.snapshot();return s.segments.length>0})()');if(ready)break;if(i===599)throw Error('No public replay words before close');await new Promise(r=>setTimeout(r,50));}success=true;
   fs.writeFileSync(resultFile,JSON.stringify({closing:true,enginePids:owned.map(c=>c.pid),overlaySynchronized:true}));
   win.close();
  }catch(error){failure=String(error);console.error("SHUTDOWN TEST",stage,failure);fs.writeFileSync(resultFile,JSON.stringify({ok:false,error:String(error)}));app.exit(1);}
 });
});
app.on('quit',()=>{
 clearTimeout(deadline);
 const living=owned.filter(c=>{try{process.kill(c.pid,0);return true;}catch{return false;}});
 const result={stage,error:failure,ok:success && living.length===0,enginePids:owned.map(c=>c.pid),remainingEngines:living.map(c=>c.pid),overlaySynchronized:true,windows:BrowserWindow.getAllWindows().length};
 fs.writeFileSync(resultFile,JSON.stringify(result,null,2));console.log(JSON.stringify(result));reported=true;
});
require(path.join(root,'out/main/index.js'));
