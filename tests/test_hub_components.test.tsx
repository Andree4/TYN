import React from 'react';
import {describe,it,expect,vi} from 'vitest';
import {render,screen,fireEvent} from '@testing-library/react';
import {Header} from '../src/platform/renderer/components/layout/Header';
import {ToolGrid} from '../src/platform/renderer/components/layout/ToolGrid';
import {HubView} from '../src/platform/renderer/views/HubView';
import {toolsList} from '../src/app/catalog';
import {workspaceFixture} from './workspace-fixture';
describe('Workspace navigation',()=>{
 it('has one set of working window controls',()=>{workspaceFixture();const minimize=vi.fn(),maximize=vi.fn(),close=vi.fn();Object.assign(window.tynAPI,{minimize,maximize,close});render(<Header onOpenSettings={()=>{}}/>);fireEvent.click(screen.getByRole('button',{name:'Minimizar'}));fireEvent.click(screen.getByRole('button',{name:'Maximizar'}));fireEvent.click(screen.getByRole('button',{name:'Cerrar TYN'}));expect(minimize).toHaveBeenCalledTimes(1);expect(maximize).toHaveBeenCalledTimes(1);expect(close).toHaveBeenCalledTimes(1);});
 it('opens implemented tools and keeps future tools unavailable',()=>{const select=vi.fn(),mode=vi.fn();render(<ToolGrid tools={toolsList} onSelectTool={select} onSelectMode={mode}/>);fireEvent.click(screen.getByRole('button',{name:'Abrir herramienta'}));expect(select).toHaveBeenCalledWith('transcriptor');expect(screen.getAllByRole('button',{name:'Próximamente'}).every(b=>b.hasAttribute('disabled'))).toBe(true);fireEvent.click(screen.getByTestId('mode-chip-persistent'));expect(mode).toHaveBeenCalledWith('transcriptor','persistent');});
 it('filters the collection and can clear search',()=>{render(<HubView tools={toolsList}/>);fireEvent.change(screen.getByRole('textbox',{name:'Buscar herramientas'}),{target:{value:'columnas'}});expect(screen.getByText('Transcriptor')).toBeTruthy();expect(screen.queryByText('Media Converter')).toBeNull();fireEvent.click(screen.getByRole('button',{name:'Limpiar búsqueda'}));expect(screen.getByText('Media Converter')).toBeTruthy();});
 it('focuses search through the existing keyboard shortcut',()=>{render(<HubView tools={toolsList}/>);fireEvent.keyDown(window,{key:'k',ctrlKey:true});expect(document.activeElement).toBe(screen.getByRole('textbox',{name:'Buscar herramientas'}));});
});
