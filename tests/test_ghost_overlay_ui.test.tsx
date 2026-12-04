import React from 'react';
import {describe,it,expect} from 'vitest';
import {render,screen,fireEvent} from '@testing-library/react';
import GhostOverlayView from '../src/modules/transcriptor/renderer/views/GhostOverlayView';
import {workspaceFixture} from './workspace-fixture';
describe('Transparent subtitle overlay',()=>{
 it('does not claim to listen while idle and exposes controls when unlocked',async()=>{const{overlay}=workspaceFixture();render(<GhostOverlayView/>);expect(await screen.findByText('Inicia una sesión desde Transcriptor')).toBeTruthy();fireEvent.click(await screen.findByRole('button',{name:'Bloquear overlay'}));expect(overlay.toggleLock).toHaveBeenCalled();expect(document.body.style.background).toBe('transparent');});
 it('shows only the translated text when selected',async()=>{const f=workspaceFixture();f.snapshot.state.settings.display='translation';f.snapshot.segments=[{id:'1',sessionId:'s',source:'system',start:0,end:1,text:'Hola',translation:'Hello',final:true,language:'es',translationStatus:'ready'}];render(<GhostOverlayView/>);expect(await screen.findByText('Hello')).toBeTruthy();expect(screen.queryByText('Hola')).toBeNull();});
});

