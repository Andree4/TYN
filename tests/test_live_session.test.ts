import {describe,it,expect,vi} from "vitest";
import {LiveSession} from "../src/modules/transcriptor/main/live-session";
import {defaultSettings,type TranscriptorSettings} from "../src/modules/transcriptor/shared/workspace";
function fixture(patch:Partial<TranscriptorSettings>={}){
 let event!:(e:any)=>void,finish!:()=>void;
 const commands:string[][]=[];
 const engine={run:vi.fn((_args:string[],callback:(e:any)=>void)=>{event=callback;return new Promise<void>(r=>finish=r);}),command:vi.fn(async(fields:string[])=>{commands.push(fields);})};
 const settings={...defaultSettings,languageMode:"fixed" as const,includeMicrophone:true,...patch};
 const audio=vi.fn(),runtime=vi.fn();
 const live=new LiveSession(engine as any,settings,{devices:[],processes:[]},audio,runtime);
 const run=live.run(["--model","public-test"]);const emit=(e:any)=>event(e);
 return {settings,engine,commands,audio,runtime,live,run,emit,finish:()=>finish()};
}
describe("Independent live session controls",()=>{
 it("mutes and reconnects the microphone without reconfiguring output or accepting late mic frames",async()=>{
  const f=fixture();f.emit({type:"ready"});await vi.waitFor(()=>expect(f.commands).toHaveLength(2));
  await f.live.configure({...f.settings,includeMicrophone:false},{devices:[],processes:[]});
  expect(f.commands.slice(2).map(c=>[c[1],c[2]])).toEqual([["mic","off"]]);
  f.emit({type:"segment",source:"mic",inputId:"mic",configurationVersion:1,text:"private",id:"0",isPartial:false,language:"es-ES"});
  expect(f.audio).not.toHaveBeenCalled();
  f.emit({type:"segment",source:"system",inputId:"output",configurationVersion:1,text:"meeting",id:"0",isPartial:false,language:"es-ES"});
  expect(f.audio).toHaveBeenCalledOnce();
  await f.live.configure(f.settings,{devices:[],processes:[]});
  f.emit({type:"segment",source:"mic",inputId:"mic",configurationVersion:1,text:"late",id:"1",isPartial:false,language:"es-ES"});
  expect(f.audio).toHaveBeenCalledOnce();
  f.emit({type:"segment",source:"mic",inputId:"mic",configurationVersion:3,text:"resumed",id:"1",isPartial:false,language:"es-ES"});
  expect(f.audio).toHaveBeenCalledTimes(2);expect(f.engine.run).toHaveBeenCalledOnce();
  f.finish();await f.run;
 });
 it("keeps the old destination on old stream revisions when the target changes",async()=>{
  const f=fixture({translate:true});f.emit({type:"ready"});await vi.waitFor(()=>expect(f.commands).toHaveLength(2));
  await f.live.configure({...f.settings,targetLanguage:"es"},{devices:[],processes:[]});
  f.emit({type:"segment",source:"system",inputId:"output",configurationVersion:1,language:"es-ES",text:"old",id:"0"});
  f.emit({type:"segment",source:"system",inputId:"output",configurationVersion:2,language:"en-US",text:"new",id:"1"});
  expect(f.audio.mock.calls.map(call=>call[0].targetLanguage)).toEqual(["en","es"]);
  f.finish();await f.run;
 });
 it("locks stable language independently and leaves continuous recognition in auto",async()=>{
  const f=fixture({languageMode:"stable",microphoneLanguageMode:"fixed",microphoneLanguage:"en-US"});f.emit({type:"ready"});await vi.waitFor(()=>expect(f.commands).toHaveLength(2));
  const final=(language:string,speechSeconds:number,version=1)=>f.emit({type:"segment",inputId:"output",source:"system",configurationVersion:version,language,speechSeconds,text:"One complete sentence with enough words",isPartial:false,id:String(speechSeconds)});
  final("es-ES",4);final("es-ES",9);
  await vi.waitFor(()=>expect(f.commands.at(-1)?.[5]).toBe("es-ES"));expect(f.commands.at(-1)?.[1]).toBe("output");
  expect(f.runtime.mock.calls.at(-1)?.[0].liveLanguages.mic.language).toBe("en-US");
  await f.live.configure({...f.settings,languageMode:"continuous"},{devices:[],processes:[]});
  const count=f.commands.length;final("en-US",14,2);final("en-US",20,2);
  expect(f.runtime.mock.calls.at(-1)?.[0].liveLanguages.output.language).toBe("en-US");
  expect(f.commands.length).toBe(count);expect(f.commands.at(-1)?.[5]).toBe("auto");
  f.finish();await f.run;
 });
});
