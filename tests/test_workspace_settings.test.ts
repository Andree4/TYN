import {describe,it,expect} from 'vitest';
import {defaultSettings,validateSettings} from '../src/modules/transcriptor/shared/workspace';
describe('Workspace configuration boundaries',()=>{
 it('allows independent history display and export choices',()=>{expect(validateSettings({...defaultSettings,display:'translation',exportContent:'both'}).display).toBe('translation');});
 it('accepts automatic detection and same-language passthrough but rejects unsupported fixed translation',()=>{
  expect(validateSettings({...defaultSettings,sourceLanguage:'auto',translate:true}).translate).toBe(true);
  expect(validateSettings({...defaultSettings,languageMode:'fixed',translate:true,targetLanguage:'es'}).targetLanguage).toBe('es');
  expect(()=>validateSettings({...defaultSettings,languageMode:'fixed',sourceLanguage:'fr-FR',translate:true})).toThrow();
 });
 it('keeps history policy while translation is temporarily off and rejects invalid settings',()=>{
  expect(validateSettings({...defaultSettings,save:'both',translate:false}).save).toBe('both');
  for(const patch of [{source:'cloud'},{pid:-1},{fontSize:999},{opacity:NaN},{sourceLanguage:'invalid'},{languageMode:'guess'}])expect(()=>validateSettings({...defaultSettings,...patch})).toThrow();
 });
});
