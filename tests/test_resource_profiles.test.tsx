import React from 'react';
import {describe,it,expect,vi} from 'vitest';
import {render,screen,fireEvent} from '@testing-library/react';
import {defaultSettings,validateSettings} from '../src/modules/transcriptor/shared/workspace';
import {ConfigurationPanel} from '../src/modules/transcriptor/renderer/components/workspace/ConfigurationPanel';
describe('Resource choices and conditional translation',()=>{
 it('keeps GPU as the default and validates explicit compact CPU selection',()=>{
  expect(defaultSettings.translationDevice).toBe('dml');
  expect(validateSettings({...defaultSettings,translationDevice:'cpu',translationModel:'compact'}).translationModel).toBe('compact');
  expect(()=>validateSettings({...defaultSettings,translationDevice:'dml',translationModel:'compact'})).toThrow('requiere CPU');
 });
 it('turns off translation when Original is selected and identifies actual microphone hardware',()=>{
  const change=vi.fn().mockResolvedValue(undefined);
  render(<ConfigurationPanel settings={{...defaultSettings,translate:true,display:'both'}} busy={false} sources={{devices:[{id:'m',name:'USB Microphone',kind:'mic',isDefault:true}],processes:[]}} onChange={change} onRefresh={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('Mostrar'),{target:{value:'original'}});
  expect(change).toHaveBeenCalledWith(expect.objectContaining({translate:false,display:'original'}));
  expect(screen.getByText('Tu micrófono no se captura. Solo se usa el audio seleccionado.')).toBeTruthy();
 });
});
