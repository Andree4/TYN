import React from 'react';
import {describe,it,expect} from 'vitest';
import {render,screen,fireEvent,waitFor} from '@testing-library/react';
import TranscriptorView from '../src/modules/transcriptor/renderer/views/TranscriptorView';
import {workspaceFixture} from './workspace-fixture';
describe('File queue workspace',()=>{
 it('adds selected paths without starting them implicitly',async()=>{const{api}=workspaceFixture();render(<TranscriptorView initialMode="batch_files"/>);fireEvent.click(await screen.findByRole('button',{name:'Seleccionar archivos'}));await waitFor(()=>expect(api.addFiles).toHaveBeenCalledWith(['/sample.wav']));expect(api.runFiles).not.toHaveBeenCalled();});
 it('passes job cancellation to the backend',async()=>{const f=workspaceFixture();f.snapshot.state.jobs=[{id:'j',path:'/a.wav',name:'a.wav',status:'transcribing',progress:20,segments:0}];f.snapshot.state.status='processing';render(<TranscriptorView initialMode="batch_files"/>);fireEvent.click(await screen.findByRole('button',{name:'Cancelar a.wav'}));expect(f.api.cancelJob).toHaveBeenCalledWith('j');});
});

