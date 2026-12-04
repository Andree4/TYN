import {describe,it,expect} from 'vitest';
import {DatabaseService} from '../src/modules/transcriptor/main/database/database.service';
describe('Session search across the complete history',()=>{
 it('paginates and applies an exclusive end date before limiting results',()=>{
  const db=new DatabaseService(':memory:');
  try {
   for(let i=0;i<45;i++)db.createSession({id:String(i),title:'Nota '+i,mode:'persistent',createdAt:1000+i,engineUsed:'test'});
   const first=db.searchSessions('',20,0,1005,1040), second=db.searchSessions('',20,20,1005,1040);
   expect(first).toHaveLength(20);expect(second).toHaveLength(15);
   expect(first[0].createdAt).toBe(1039);expect(second.at(-1)?.createdAt).toBe(1005);
   expect(new Set([...first,...second].map(s=>s.id)).size).toBe(35);
  }finally{db.close();}
 });
 it('finds older transcript text before applying the result limit and handles punctuation literally',()=>{
  const db=new DatabaseService(':memory:');
  try{
   for(let i=0;i<3;i++)db.createSession({id:String(i),title:'Sesión '+i,mode:'persistent',createdAt:i,engineUsed:'test'});
   db.saveSegment({id:'phrase',sessionId:'0',speaker:'SYSTEM',startTime:0,endTime:1,originalText:'Proyecto de transcripción',createdAt:1});
   expect(db.listSessions(1)[0].id).toBe('2');expect(db.searchSessions('transcripción',1)[0].id).toBe('0');
   expect(()=>db.searchSessions('" OR * : ?')).not.toThrow();
  }finally{db.close();}
 });
});
