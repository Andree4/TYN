import {describe,it,expect} from "vitest";
import {mkdtempSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import Database from "better-sqlite3";
import {DatabaseService} from "../src/modules/transcriptor/main/database/database.service";
describe("Dynamic segment metadata migration",()=>{
 it("preserves legacy rows and round-trips each fragment's own language and destination",()=>{
  const file=join(mkdtempSync(join(tmpdir(),"tyn-dynamic-db-")),"history.db");
  let service=new DatabaseService(file);
  service.createSession({id:"s",mode:"persistent" as any,title:"Public test",createdAt:1,engineUsed:"test",sourceLanguage:"es-ES",targetLanguage:"en"});
  service.saveSegment({id:"old",sessionId:"s",speaker:"SYSTEM",startTime:0,endTime:1,originalText:"Original preserved",createdAt:1});service.close();
  const old=new Database(file);for(const column of ["language","target_language","metadata_json"])old.exec("ALTER TABLE transcript_segments DROP COLUMN "+column);old.close();
  service=new DatabaseService(file);
  expect(service.getSessionSegments("s")[0].originalText).toBe("Original preserved");
  service.saveSegment({id:"new1",sessionId:"s",speaker:"TÚ",startTime:2,endTime:3,originalText:"Hola",translatedText:"Hello",language:"es-ES",targetLanguage:"en",metadataJson:JSON.stringify({translationModel:"advanced",save:"both"}),createdAt:2});
  service.saveSegment({id:"new2",sessionId:"s",speaker:"SYSTEM",startTime:4,endTime:5,originalText:"Meeting",translatedText:"Reunión",language:"en-US",targetLanguage:"es",metadataJson:JSON.stringify({translationModel:"standard",save:"both"}),createdAt:3});service.close();
  service=new DatabaseService(file);const rows=service.getSessionSegments("s");
  expect(rows.map(row=>row.language)).toEqual([undefined,"es-ES","en-US"]);
  expect(rows.map(row=>row.targetLanguage)).toEqual([null,"en","es"]);
  expect(rows[1].speaker).toBe("TÚ");expect(JSON.parse(rows[1].metadataJson!).translationModel).toBe("advanced");service.close();
 });
});
