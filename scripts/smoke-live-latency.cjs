// Timed public-file replay through the live pipeline and hidden column renderer.
// Fail-safe source is this silent Electron process, never system audio or mic.
const {app}=require('electron'),fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..'),data=path.join(root,'labs/advanced-integration');
fs.writeFileSync(path.join(data,'platform-settings.json'),JSON.stringify({isComplete:true}));
app.setAppPath(root);app.setPath('userData',data);
let audioStart=0,replay=false;const originalSpawn=cp.spawn;
cp.spawn=function(executable,args,options){
 if(String(executable).endsWith('tyn-transcriptor.exe')&&args.includes('--model')){
  if(!args.includes('--dynamic'))throw Error('Expected managed dynamic public replay');
  args=[...args,'--dynamic-file-output',path.join(root,'labs/transcriptor/samples/shared-inputs.wav'),'--dynamic-file-mic',path.join(root,'labs/transcriptor/samples/es-reference.wav'),'--pace','1'];replay=true;
 }
 const child=originalSpawn.call(this,executable,args,options);
 if(replay&&String(executable).endsWith('tyn-transcriptor.exe')&&args.includes('--model')){let buffer='';child.stdout.on('data',b=>{buffer+=b;let n;while((n=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,n);buffer=buffer.slice(n+1);try{if(JSON.parse(line).type==='ready')audioStart=Date.now();}catch{}}});}
 return child;
};
let primary;const timer=setTimeout(()=>{console.error('Live timing timeout');app.exit(1);},180000);
app.on('browser-window-created',(_event,win)=>{
 win.show=()=>{};win.focus=()=>{};if(win.getTitle()==='TYN · Abriendo'||primary)return;primary=win;
 win.webContents.once('did-finish-load',async()=>{try{
  const result=await win.webContents.executeJavaScript(`(async()=>{
   const wait=async selector=>{for(let i=0;i<600;i++){const item=document.querySelector(selector);if(item)return item;await new Promise(r=>setTimeout(r,50));}throw Error('Missing '+selector);};
   (await wait('[data-testid="tool-card-transcriptor"]')).querySelector('button.ui-button.primary').click();
   await wait('.reading-document');const api=window.tynAPI.workspace,initial=await api.snapshot();
   await api.settings({...initial.state.settings,source:'process',pid:${process.pid},includeMicrophone:false,sourceLanguage:'en-US',languageMode:'fixed',translate:true,targetLanguage:'es',display:'both',save:'none',translationModel:'advanced',translationDevice:'vulkan',liveProfile:'throughput'});
   let firstAsr=0,firstAsrEnd=0,firstTranslation=0,firstDom=0;
   const off=api.onEvent(e=>{if(e.type!=='segment')return;if(!firstAsr&&e.segment.text){firstAsr=Date.now();firstAsrEnd=e.segment.end;}if(!firstTranslation&&(e.segment.translationPreview||e.segment.translation))firstTranslation=Date.now();});
   const documentView=await wait('.reading-document');
   const observer=new MutationObserver(()=>{if(!firstDom&&documentView.querySelector('.reading-translation p > span:not(.translation-pending):not(.translation-error)')?.textContent.trim())firstDom=Date.now();});observer.observe(documentView,{childList:true,subtree:true,characterData:true});
   await api.start('persistent');let snapshot;
   for(let i=0;i<3000;i++){snapshot=await api.snapshot();if(snapshot.state.status==='error')throw Error(snapshot.state.error);if(['idle','paused'].includes(snapshot.state.status)&&snapshot.segments.length){await api.stop();break;}await new Promise(r=>setTimeout(r,50));}
   observer.disconnect();off();if(!firstDom||!firstTranslation)throw Error('Live translation did not reach columns');
   return {firstAsr,firstAsrEnd,firstTranslation,firstDom,columnsAfterEventMs:firstDom-firstTranslation,segments:snapshot.segments.length};
  })()`);
  if(!replay||!audioStart)throw Error('Public replay was not used');
  const metrics={ok:true,publicReplay:true,firstAsrAfterAudioStartMs:result.firstAsr-audioStart,firstTranslationAfterAudioStartMs:result.firstTranslation-audioStart,columnsAfterEventMs:result.columnsAfterEventMs,segments:result.segments};
  fs.writeFileSync(path.join(data,'live-latency.json'),JSON.stringify(metrics,null,2));console.log(JSON.stringify(metrics));clearTimeout(timer);app.quit();
 }catch(error){console.error(error);clearTimeout(timer);app.exit(1);}});
});
require(path.join(root,'out/main/index.js'));
