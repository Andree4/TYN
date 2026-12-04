import {describe,it,expect} from "vitest";
import {LiveLanguageTracker} from "../src/modules/transcriptor/main/live-language";
const words="This is a sufficiently long spoken sentence";
describe("Sustained per-input language evidence",()=>{
 it("does not lock after the first phrase, and stable mode keeps its decision",()=>{
  const tracker=new LiveLanguageTracker("stable","es-ES");
  expect(tracker.observe("en-US",10,words,true)).toBe(false);
  expect(tracker.state().status).toBe("detecting");
  expect(tracker.observe("en-US",13,words,true)).toBe(true);
  tracker.observe("es-ES",25,words,true);tracker.observe("es-ES",40,words,true);
  expect(tracker.state().language).toBe("en-US");
 });
 it("continuous mode requires repeated sustained evidence to switch",()=>{
  const tracker=new LiveLanguageTracker("continuous","es-ES");
  tracker.observe("es-ES",4,words,true);tracker.observe("es-ES",9,words,true);
  tracker.observe("en-US",13,"Hello",true);
  expect(tracker.state().language).toBe("es-ES");
  tracker.observe("en-US",18,words,true);expect(tracker.state().language).toBe("es-ES");
  tracker.observe("en-US",23,words,true);expect(tracker.state().language).toBe("en-US");
 });
 it("ignores partials and resets the speech baseline after input reconnection",()=>{
  const tracker=new LiveLanguageTracker("stable","es-ES",50);
  tracker.observe("en-US",60,words,false);expect(tracker.state().speechSeconds).toBe(0);
  tracker.observe("es-ES",4,words,true);tracker.observe("es-ES",9,words,true);
  expect(tracker.state().language).toBe("es-ES");
 });
});
