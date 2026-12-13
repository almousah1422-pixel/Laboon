import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
Object.assign(process.env,{GCLOUD_PROJECT:'demo-laboon-local',FUNCTIONS_EMULATOR:'true',FIRESTORE_EMULATOR_HOST:'127.0.0.1:8080',FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9099'});
const services=await import('../../functions/lib/index.js');
const {getFirestore}=await import('firebase-admin/firestore');const db=getFirestore();
const {subscriptionRef,digest}=await import('../../functions/lib/subscription-service.js');
const {addGrant}=await import('../../functions/lib/entitlement-policy.js');
const {newGame,addSeat}=await import('../../functions/lib/al-taghia/engine.js');
const hex=()=>randomBytes(32).toString('hex');
async function fixture(mode,count){
 const a=await(await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=local-test',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'atomic-'+randomUUID()+'@example.test',password:'Fixture-'+randomUUID(),returnSecureToken:true})})).json();assert.ok(a.idToken);
 const uid=a.localId,secret=hex();const auth={uid,token:{auth_time:Math.floor(Date.now()/1000),firebase:{sign_in_provider:'password'}}};
 await services.startAccountSession.run({auth,data:{secret,operationId:randomUUID()}});
 await db.doc('games/al-taghia').set({name:'الطاغية',enabled:true,visible:true,maxMatchMinutes:60,sessionMode:'direct',revision:1,order:0},{merge:true});
 await subscriptionRef(uid,'al-taghia').set(addGrant(undefined,'al-taghia','الطاغية','fixture',30,5,Date.now()));
 const c={device:hex(),tab:randomUUID(),sessionSecret:secret};
 const room=await services.alTaghiaCreateRoom.run({auth,data:{...c,name:'مضيف',playing:false,mode,operationId:randomUUID()}});c.code=room.code;
 // Synthetic seats are private emulator fixtures; production admission is covered by the HTTP suite.
 const state=db.doc('alTaghiaRooms/'+c.code+'/alTaghiaServer/state');const r=(await state.get()).data();
 for(let i=0;i<count;i++)addSeat(r.game,randomUUID(),'لاعب '+i);
 await state.set(r);await db.doc('alTaghiaRooms/'+c.code).set(r.game.board);
 const act=async(decision,id=randomUUID(),sequence)=>{const b=(await state.get()).data().game.board;const m=(await db.doc('alTaghiaRooms/'+c.code+'/access/'+uid).get()).data();return {auth,data:{...c,decision,id,sequence:sequence??m.sequence+1,epoch:b.epoch,version:b.version}};};
 return {uid,c,state,act,remaining:async()=>(await subscriptionRef(uid,'al-taghia').get()).data().grants[0].remaining};
}
async function failWrite(match,run){const original=db.runTransaction;db.runTransaction=function(update,options){return original.call(this,tx=>update(new Proxy(tx,{get(target,key){if(['set','update','create','delete'].includes(key))return(ref,...args)=>{if(match(ref))throw Error('INJECTED_WRITE_FAILURE');return target[key](ref,...args);};const value=target[key];return typeof value==='function'?value.bind(target):value;}})),options);};try{await assert.rejects(run,/INJECTED_WRITE_FAILURE/);}finally{db.runTransaction=original;}}
test('atomic lifecycle survives aborted start, aborted terminal, concurrent retries and replay at 5 and 10 seats',async()=>{
 const savedGame=await db.doc('games/al-taghia').get();
 try { for(const [mode,count] of [['shared',5],['phones',10]]){
  const f=await fixture(mode,count),request=await f.act({kind:'deal'});
  await failWrite(ref=>ref.path===f.state.path,()=>services.alTaghiaAct.run(request));
  assert.equal(await f.remaining(),5);assert.equal((await f.state.get()).data().game.board.phase,'lobby');
  const sessionId=digest(f.uid+':al-taghia:'+request.data.id);
  assert.equal((await db.doc('gameSessions/'+sessionId).get()).exists,false);
  assert.equal((await db.doc('activeSessionLocks/'+digest(f.uid+':al-taghia')).get()).exists,false);
  const results=await Promise.all([services.alTaghiaAct.run(request),services.alTaghiaAct.run(request)]);assert.deepEqual(results[0],results[1]);assert.equal(await f.remaining(),4);
  assert.equal((await f.state.get()).data().platformSessionId,sessionId);
  const cancel=await f.act({kind:'cancel'});
  await failWrite(ref=>ref.path==='gameSessions/'+sessionId,()=>services.alTaghiaAct.run(cancel));
  assert.equal((await f.state.get()).data().game.board.phase,'roles');assert.equal((await db.doc('gameSessions/'+sessionId).get()).data().status,'active');
  await services.alTaghiaAct.run(cancel);await services.alTaghiaAct.run(cancel);
  assert.equal((await db.doc('gameSessions/'+sessionId).get()).data().status,'closed');
  // Simulate a terminal board saved by the former two-commit implementation.
  await db.doc('gameSessions/'+sessionId).update({status:'active'});
  await db.doc('auditLogs/session-finished-'+sessionId).delete();
  await db.doc('activeSessionLocks/'+digest(f.uid+':al-taghia')).set({matchId:sessionId,expiresAt:Date.now()+60_000});
  await services.alTaghiaAct.run(await f.act({kind:'replay'}));
  assert.equal((await db.doc('gameSessions/'+sessionId).get()).data().status,'closed');
  assert.equal((await db.doc('activeSessionLocks/'+digest(f.uid+':al-taghia')).get()).exists,false);
  await services.alTaghiaAct.run(await f.act({kind:'deal'}));assert.equal(await f.remaining(),3);
  const next=(await f.state.get()).data().platformSessionId;assert.notEqual(next,sessionId);
  // An engine finish must retain the existing hard TTL rather than extend an expired permit.
  await db.doc('gameSessions/'+next).update({expiresAt:Date.now()-1});
  await services.alTaghiaAct.run(await f.act({kind:'close'}));
  assert.equal((await db.doc('gameSessions/'+next).get()).data().status,'expired');
  assert.equal((await db.doc('activeSessionLocks/'+digest(f.uid+':al-taghia')).get()).exists,false);
 }}finally{if(savedGame.exists)await savedGame.ref.set(savedGame.data());else await savedGame.ref.delete();}
});
