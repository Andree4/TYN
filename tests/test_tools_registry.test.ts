import {describe,it,expect} from 'vitest';
import {toolsList,getToolById,filterTools} from '../src/app/catalog';
describe('Tool catalog',()=>{
 it('keeps future tools independent and advertises only implemented transcription variants',()=>{
  expect(toolsList).toHaveLength(4);const t=getToolById('transcriptor');expect(t?.badge).toBe('GPU local');
  expect(t?.modes?.map(m=>m.id)).toEqual(['ghost','persistent','batch_files','history']);expect(t?.commands).toEqual([]);
  expect(getToolById('media-converter')?.status).toBe('coming_soon');expect(getToolById('unknown')).toBeUndefined();
 });
 it('searches names and actual variants',()=>{expect(filterTools('')).toHaveLength(4);expect(filterTools('columnas').map(t=>t.id)).toEqual(['transcriptor']);expect(filterTools('OCR').map(t=>t.id)).toEqual(['ocr-inspector']);expect(filterTools('xyz-nonexistent')).toEqual([]);});
});
