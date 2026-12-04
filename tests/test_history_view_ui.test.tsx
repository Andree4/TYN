import React from 'react';
import {describe,it,expect} from 'vitest';
import {render,screen,fireEvent,waitFor} from '@testing-library/react';
import TranscriptorView from '../src/modules/transcriptor/renderer/views/TranscriptorView';
import {workspaceFixture} from './workspace-fixture';
describe('History workspace',()=>{
 it('requires explicit confirmation before deleting a saved session',async()=>{
  const{api}=workspaceFixture();(api.history as any).mockResolvedValue([{id:'s',title:'Reunión',createdAt:1,durationSeconds:4}]);
  render(<TranscriptorView initialMode="history"/>);fireEvent.click(await screen.findByRole('button',{name:'Eliminar Reunión'}));expect(api.deleteSession).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Confirmar eliminación'}));await waitFor(()=>expect(api.deleteSession).toHaveBeenCalledWith('s'));
 });
 it('sends the search term to the local repository',async()=>{const{api}=workspaceFixture();render(<TranscriptorView initialMode="history"/>);fireEvent.change(await screen.findByLabelText('Buscar en historial'),{target:{value:'prueba'}});await waitFor(()=>expect(api.history).toHaveBeenCalledWith('prueba',{offset:0,limit:21}));});
});

