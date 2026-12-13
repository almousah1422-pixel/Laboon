import {test} from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
Object.assign(process.env,{GCLOUD_PROJECT:'demo-laboon-local',FIRESTORE_EMULATOR_HOST:'127.0.0.1:8080'});
await import('../../functions/lib/session-service.js');const {getFirestore}=await import('firebase-admin/firestore');const db=getFirestore();
const {createGameCatalogueService}=await import('../../functions/lib/game-catalogue-service.js');
test('pagination merges 65 registered games across partitions, preserves ties and excludes hidden and foreign records',async()=>{
 const prefix='page-'+randomUUID().slice(0,8)+'-',defs=Array.from({length:65},(_,i)=>({id:prefix+String(i).padStart(2,'0'),defaultName:'اختبار',defaultSettings:{},version:'1',type:'solo',playPath:'/play/test',adminPath:'/admin/test',capabilities:[]}));
 const batch=db.batch();defs.forEach((d,i)=>batch.set(db.doc('games/'+d.id),{name:d.id,visible:i%7!==0,enabled:i%2===0,order:i%3}));batch.set(db.doc('games/'+prefix+'foreign'),{name:'foreign',visible:true,order:-1});await batch.commit();
 const service=createGameCatalogueService(defs),all=[];let cursor;
 do{const page=await service.listPublicGames({cursor});assert.ok(page.items.length<=20);all.push(...page.items.map(x=>x.id));cursor=page.nextCursor;}while(cursor);
 const expected=defs.map((d,i)=>({...d,i})).filter(d=>d.i%7!==0).sort((a,b)=>a.i%3-b.i%3||a.id.localeCompare(b.id)).map(d=>d.id);assert.deepEqual(all,expected);assert.equal(new Set(all).size,all.length);
 await assert.rejects(service.listPublicGames({cursor:prefix+'foreign'}));
});
