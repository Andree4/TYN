import {describe,it,expect,vi} from 'vitest';
const mocks=vi.hoisted(()=>({windows:[] as any[]}));
vi.mock('electron',()=>({app:{getAppPath:()=>process.cwd()},screen:{getAllDisplays:()=>[{workArea:{x:0,y:0,width:1920,height:1080}}]},BrowserWindow:class{
 options:any;events=new Map();webContents={send:vi.fn(),isDestroyed:()=>false};
 constructor(options:any){this.options=options;mocks.windows.push(this);}
 setAlwaysOnTop=vi.fn();setIgnoreMouseEvents=vi.fn();loadFile=vi.fn();loadURL=vi.fn();show=vi.fn();hide=vi.fn();isDestroyed=()=>false;
 on(name:string,callback:()=>void){this.events.set(name,callback);}getBounds(){return{x:40,y:50,width:760,height:140};}
}}));
import {OverlayWindowManager} from '../src/modules/transcriptor/main/windows/overlay-window';
describe('Overlay window lifecycle',()=>{
 it('creates one transparent window and reuses it',()=>{const manager=new OverlayWindowManager();const first=manager.getOrCreateOverlayWindow();expect(manager.getOrCreateOverlayWindow()).toBe(first);expect((first as any).options.transparent).toBe(true);expect((first as any).options.webPreferences.contextIsolation).toBe(true);});
 it('locks click-through and broadcasts unlock so both windows agree',()=>{const manager=new OverlayWindowManager();const win=manager.getOrCreateOverlayWindow();expect(manager.isClickThroughLocked()).toBe(true);manager.toggleClickThrough();expect(win.setIgnoreMouseEvents).toHaveBeenCalledWith(false);expect(win.webContents.send).toHaveBeenCalledWith('overlay:lock-changed',false);});
 it('hides independently of capture and releases the cached window on close',()=>{const manager=new OverlayWindowManager();const win=manager.getOrCreateOverlayWindow();manager.openOverlay();manager.closeOverlay();expect(win.show).toHaveBeenCalled();expect(win.hide).toHaveBeenCalled();(win as any).events.get('closed')();expect(manager.getWindow()).toBeNull();});
});
