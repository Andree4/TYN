import React from 'react';
import {describe,it,expect,vi} from 'vitest';
import {render,screen,fireEvent,cleanup} from '@testing-library/react';
import {LiveControlsPanel} from '../src/modules/transcriptor/renderer/components/workspace/LiveControlsPanel';
import {workspaceFixture} from './workspace-fixture';
describe('Live session quick controls',()=>{
 it('keeps translation, microphone and pause actionable during capture without changing history',()=>{
  const f=workspaceFixture();const change=vi.fn().mockResolvedValue(undefined);
  f.snapshot.state.status='listening';f.snapshot.state.settings.save='both';
  render(<LiveControlsPanel state={f.snapshot.state} active onChange={change} onAction={action=>void action()}/>);
  fireEvent.click(screen.getByRole('checkbox',{name:/Traducir en directo/}));
  expect(change).toHaveBeenCalledWith({translate:true,display:'both',exportContent:'both'});
  fireEvent.click(screen.getByRole('button',{name:/Mi micrófono: apagado/}));
  expect(change).toHaveBeenCalledWith({includeMicrophone:true});
  fireEvent.click(screen.getByRole('button',{name:'Pausar entradas'}));
  expect(change).toHaveBeenCalledWith({capturePaused:true});cleanup();
 });
 it('exposes source-specific detection and recovery rather than a single global language',()=>{
  const f=workspaceFixture();f.snapshot.state.liveInputs={output:{status:'listening'},mic:{status:'error',error:'Micrófono desconectado'}};
  f.snapshot.state.liveLanguages={output:{mode:'stable',status:'stable',language:'en-US',speechSeconds:9},mic:{mode:'continuous',status:'detecting',speechSeconds:0}};
  render(<LiveControlsPanel state={f.snapshot.state} active onChange={vi.fn()} onAction={action=>void action()}/>);
  expect(screen.getByText(/Capturando · English/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'Reconectar'}));
  expect(f.api.reconnectInput).toHaveBeenCalledWith('mic');cleanup();
 });
});
