import {describe,it,expect,vi} from "vitest";
import {TranslationWorkQueue} from "../src/modules/transcriptor/main/translation/work-queue";
describe("Translation lifecycle queue",()=>{
 it("serializes model work and pauses queued requests without running them",async()=>{
  let release!:()=>void;const abort=vi.fn(async()=>release?.());
  const queue=new TranslationWorkQueue(abort),order:string[]=[];
  const first=queue.run("one",async()=>{order.push("first");await new Promise<void>(r=>release=r);return "one";});
  await vi.waitFor(()=>expect(order).toEqual(["first"]));
  const second=queue.run("two",async()=>{order.push("second");return "two";});
  const settled=Promise.allSettled([first,second]);await queue.pause();
  expect((await settled).every(value=>value.status==="rejected")).toBe(true);
  expect(order).toEqual(["first"]);expect(abort).toHaveBeenCalledOnce();
  expect(await queue.run("new",async()=>"new")).toBe("new");
 });
 it("bounds retained text and requests during a slow model load",async()=>{
  let release!:()=>void;const queue=new TranslationWorkQueue(async()=>release?.());
  const requests=[queue.run("first",async()=>{await new Promise<void>(r=>release=r);return "";})];
  await vi.waitFor(()=>expect(release).toBeDefined());
  for(let i=1;i<32;i++)requests.push(queue.run("pending",async()=>""));
  await expect(queue.run("overflow",async()=>"")).rejects.toThrow("retraso");
  const settled=Promise.allSettled(requests);await queue.pause();await settled;
  await queue.drain();expect(queue.busy).toBe(false);
  await expect(queue.run("x".repeat(64001),async()=>"")).rejects.toThrow("retraso");
 });
});
