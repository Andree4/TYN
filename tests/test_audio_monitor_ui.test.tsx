import React from 'react';
import {describe,it,expect} from 'vitest';
import {render,screen,act} from '@testing-library/react';
import TranscriptorView from '../src/modules/transcriptor/renderer/views/TranscriptorView';
import {workspaceFixture} from './workspace-fixture';
describe('Native capture status',()=>{
 it('reflects confirmed native listening state and level events',async()=>{const f=workspaceFixture();render(<TranscriptorView/>);await screen.findByTestId('transcriptor-screen');act(()=>f.emit({type:'state',state:{...f.snapshot.state,status:'listening',inputs:[{source:'system',name:'Salida'}]}}));expect(screen.getByText('Escuchando')).toBeTruthy();act(()=>f.emit({type:'level',level:.5,inputLevels:{system:.5}}));expect(screen.getAllByRole('progressbar').some(e=>e.getAttribute('value')==='0.5')).toBe(true);});
});
