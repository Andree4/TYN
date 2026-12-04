import {describe,it,expect,vi} from 'vitest';
const mocks=vi.hoisted(()=>({invoke:vi.fn(),send:vi.fn(),on:vi.fn(),removeListener:vi.fn(),expose:vi.fn(),getPathForFile:vi.fn().mockReturnValue('C:/audio.wav')}));
vi.mock('electron',()=>({ipcRenderer:mocks,contextBridge:{exposeInMainWorld:mocks.expose},webUtils:{getPathForFile:mocks.getPathForFile}}));
import {tynAPI} from '../src/preload/index';
describe('Desktop preload boundaries',()=>{
 it('exposes only platform operations, overlay and typed workspace commands',async()=>{
  vi.resetModules();const {tynAPI:loaded}=await import('../src/preload/index');
  expect(mocks.expose).toHaveBeenCalledWith('tynAPI',loaded);
  await tynAPI.workspace!.start('persistent');expect(mocks.invoke).toHaveBeenCalledWith('transcriptor:workspace:start','persistent');
  await tynAPI.workspace!.stop();expect(mocks.invoke).toHaveBeenCalledWith('transcriptor:workspace:stop');
  expect('audio' in tynAPI).toBe(false);expect('transcriptor' in tynAPI).toBe(false);
 });
 it('resolves dropped files in preload and removes event subscriptions',()=>{
  expect(tynAPI.workspace!.filePaths([new File(['x'],'audio.wav')])).toEqual(['C:/audio.wav']);
  const off=tynAPI.workspace!.onEvent(()=>{});expect(mocks.on).toHaveBeenCalledWith('transcriptor:workspace-event',expect.any(Function));off();expect(mocks.removeListener).toHaveBeenCalledWith('transcriptor:workspace-event',expect.any(Function));
 });
 it('keeps window control and overlay unlock routes explicit',async()=>{
  tynAPI.minimize();expect(mocks.send).toHaveBeenCalledWith('window:minimize');await tynAPI.overlay.toggleLock();expect(mocks.invoke).toHaveBeenCalledWith('overlay:toggle-lock');
 });
});
