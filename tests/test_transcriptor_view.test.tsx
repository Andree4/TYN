import React from 'react';
import {describe,it,expect} from 'vitest';
import {render,screen,fireEvent,waitFor,act} from '@testing-library/react';
import TranscriptorView from '../src/modules/transcriptor/renderer/views/TranscriptorView';
import {workspaceFixture} from './workspace-fixture';
describe('Transcriptor workspace',()=>{
 it('starts capture only from the explicit action and selects the requested variant',async()=>{
  const{api}=workspaceFixture();render(<TranscriptorView initialMode="persistent"/>);
  await screen.findByRole('button',{name:'Iniciar registro'});expect(api.start).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Iniciar registro'}));expect(api.start).toHaveBeenCalledWith('persistent');
 });
 it('opens the native overlay and keeps the unlock recovery available',async()=>{
  const{overlay}=workspaceFixture();render(<TranscriptorView initialMode="ghost"/>);
  fireEvent.click(await screen.findByRole('button',{name:'Mostrar overlay'}));expect(overlay.open).toHaveBeenCalled();
  expect(screen.getByText(/Alt \+ Shift \+ O/)).toBeTruthy();
 });
 it('updates the same partial phrase and preserves earlier confirmed phrases',async()=>{
  const{emit,snapshot}=workspaceFixture();snapshot.state.sessionId='s';render(<TranscriptorView/>);await screen.findByTestId('transcriptor-screen');
  const segment={id:'1',sessionId:'s',source:'system',start:0,end:1,text:'Parcial',final:false,language:'es',translationStatus:'off' as const};
  act(()=>emit({type:'segment',segment}));expect(await screen.findByText('Parcial')).toBeTruthy();
  act(()=>emit({type:'segment',segment:{...segment,text:'Frase confirmada',final:true}}));
  act(()=>emit({type:'segment',segment:{...segment,id:'2',text:'Siguiente'}}));
  expect(screen.queryByText('Parcial')).toBeNull();expect(screen.getByText('Frase confirmada')).toBeTruthy();expect(screen.getByText('Siguiente')).toBeTruthy();
 });
 it('shows native errors rather than claiming successful capture',async()=>{
  const{api}=workspaceFixture();(api.start as any).mockRejectedValue(new Error('GPU ocupada'));render(<TranscriptorView/>);
  fireEvent.click(await screen.findByRole('button',{name:'Iniciar registro'}));await waitFor(()=>expect(screen.getByRole('alert').textContent).toContain('GPU ocupada'));
 });
});

