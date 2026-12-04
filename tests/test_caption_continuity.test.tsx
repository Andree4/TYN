import React,{createRef} from 'react';
import {afterEach,describe,it,expect,vi} from 'vitest';
import {render,screen,renderHook,act} from '@testing-library/react';
import {TranscriptPanel} from '../src/modules/transcriptor/renderer/components/workspace/TranscriptPanel';
import {captionCandidate,useCaptionFrame} from '../src/modules/transcriptor/renderer/use-caption-frame';
import type {TranscriptItem} from '../src/modules/transcriptor/shared/workspace';
import {performancePresets} from '../src/modules/transcriptor/shared/performance-presets';
const first:TranscriptItem={id:'a',sessionId:'s',source:'system',text:'Primero',translation:'First',translationStatus:'ready',final:true,language:'es',start:0,end:1,updatedAt:1};
const next:TranscriptItem={...first,id:'b',text:'Segundo',translation:undefined,translationStatus:'pending',start:2,end:3,updatedAt:2};
afterEach(()=>vi.useRealTimers());
describe('Translation continuity',()=>{
 it('shows streaming translation in columns and retains previously completed phrases',()=>{
  render(<TranscriptPanel items={[first,{...next,translationPreview:'Second word'}]} display="both" targetLanguage="en" scroll={createRef()}/>);
  expect(screen.getByText('First')).toBeTruthy();expect(screen.getByText('Second word')).toBeTruthy();
 });
 it('keeps the prior translated caption instead of replacing it with a pending phrase',()=>{
  expect(captionCandidate([first,next],'both')?.id).toBe('a');
  expect(captionCandidate([first,next],'original')?.id).toBe('b');
 });
 it('holds a short caption long enough to read before showing another translated phrase',()=>{
  vi.useFakeTimers();const {result,rerender}=renderHook(({items})=>useCaptionFrame(items,'both'),{initialProps:{items:[first]}});
  rerender({items:[first,{...next,translation:'Second'}]});expect(result.current?.id).toBe('a');
  act(()=>vi.advanceTimersByTime(1800));expect(result.current?.id).toBe('b');
  rerender({items:[]});expect(result.current).toBeUndefined();
 });
 it('starts the reading time when translation first appears, after the initial wait',()=>{
  vi.useFakeTimers();const pending={...first,translation:undefined,translationStatus:'pending' as const};
  const {result,rerender}=renderHook(({items})=>useCaptionFrame(items,'both'),{initialProps:{items:[pending] as TranscriptItem[]}});
  act(()=>vi.advanceTimersByTime(5000));rerender({items:[first]});
  rerender({items:[first,{...next,translation:'Second'}]});expect(result.current?.id).toBe('a');
  act(()=>vi.advanceTimersByTime(1800));expect(result.current?.id).toBe('b');
 });
 it('presets change performance without enabling translation or changing privacy choices',()=>{
  for(const preset of performancePresets){expect(preset.settings.translate).toBeUndefined();expect(preset.settings.save).toBeUndefined();expect(preset.settings.source).toBeUndefined();}
  expect(performancePresets.find(p=>p.id==='multitask')?.settings).toMatchObject({translationDevice:'cpu',translationModel:'compact',liveProfile:'fast'});
 });
});
