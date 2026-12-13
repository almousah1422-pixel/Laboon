import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
Object.assign(process.env,{GCLOUD_PROJECT:'demo-laboon-local',FUNCTIONS_EMULATOR:'true',FIRESTORE_EMULATOR_HOST:'127.0.0.1:8080',FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9099'});
const s=await import('../../functions/lib/index.js');
const {getFirestore}=await import('firebase-admin/firestore');const db=getFirestore();
const {subscriptionRef}=await import('../../functions/lib/subscription-service.js');
const {addGrant}=await import('../../functions/lib/entitlement-policy.js');
const hex=()=>randomBytes(32).toString('hex');

test('decision receipts are caller-only, ordered and retry-safe for simultaneous votes in both modes',async()=>{
 const saved=await db.doc('games/al-taghia').get();
 try{for(const [mode,count] of [['shared',5],['phones',10]]){
  const user=await(await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=local-test',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'receipt-'+randomUUID()+'@example.test',password:'Fixture-'+randomUUID(),returnSecureToken:true})})).json();assert.ok(user.idToken);
  const host={auth:{uid:user.localId,token:{auth_time:Math.floor(Date.now()/1000),firebase:{sign_in_provider:'password'}}},c:{device:hex(),tab:randomUUID(),sessionSecret:hex()}};
  await s.startAccountSession.run({auth:host.auth,data:{secret:host.c.sessionSecret,operationId:randomUUID()}});
  await db.doc('games/al-taghia').set({name:'الطاغية',enabled:true,visible:true,maxMatchMinutes:60,sessionMode:'direct',revision:1,order:0},{merge:true});await subscriptionRef(user.localId,'al-taghia').set(addGrant(undefined,'al-taghia','الطاغية','receipt-fixture',30,5,Date.now()));
  const room=await s.alTaghiaCreateRoom.run({auth:host.auth,data:{...host.c,name:'مضيف',playing:false,mode,operationId:randomUUID()}});host.c.code=room.code;
  const boardRef=db.doc('alTaghiaRooms/'+room.code),players=[];
  for(let i=0;i<count;i++){
   const c={code:room.code,device:hex(),tab:randomUUID()},identity=await s.alTaghiaIssueGuestIdentity.run({data:c}),auth={uid:identity.uid,token:{firebase:{sign_in_provider:'custom'}}};
   const entered=await s.alTaghiaEnterRoom.run({auth,data:{...c,name:'لاعب '+i,guest:true}});players.push({auth,c,seat:entered.seat});
  }
  async function request(p,decision){const [b,m]=await db.getAll(boardRef,boardRef.collection('access').doc(p.auth.uid));return{auth:p.auth,data:{...p.c,decision,id:randomUUID(),sequence:m.get('sequence')+1,epoch:b.get('epoch'),version:b.get('version')}};}
  const act=async(p,d)=>s.alTaghiaAct.run(await request(p,d));
  const reads={get:0,getAll:0},original=db.runTransaction;
  db.runTransaction=function(update,options){return original.call(this,tx=>update(new Proxy(tx,{get(target,key){const value=target[key];if(['get','getAll'].includes(key))return(...args)=>{reads[key]++;return value.apply(target,args);};return typeof value==='function'?value.bind(target):value;}})),options);};
  try{await s.alTaghiaHeartbeat.run({auth:players[0].auth,data:players[0].c});}finally{db.runTransaction=original;}
  assert.deepEqual(reads,{get:0,getAll:1});
  const deal=await act(host,{kind:'deal'});assert.equal(Object.hasOwn(deal,'personal'),false);
  for(const p of players){const receipt=await act(p,{kind:'ready'});assert.deepEqual(receipt.personal,await s.alTaghiaReadPersonal.run({auth:p.auth,data:{...p.c,epoch:receipt.personal.epoch}}));assert.equal(receipt.personal.seat,p.seat);}
  await act(host,{kind:'start'});let board=(await boardRef.get()).data();const president=players.find(p=>p.seat===board.president);
  const nomination=await act(president,{kind:'nominate',target:board.eligible[0]});assert.equal(nomination.personal.vote,null);
  const first=players[0],firstRequest=await request(first,{kind:'vote',yes:true});
  // Exceeds the instance queue bound, exercising the ordinary-transaction fallback concurrently.
  const duplicates=await Promise.all(Array.from({length:20},()=>s.alTaghiaAct.run(firstRequest))),initial=duplicates[0];
  duplicates.forEach(r=>assert.deepEqual(r,initial));assert.equal(initial.personal.vote,true);
  assert.equal((await boardRef.get()).get('voted').length,1);
  const changedRequest=await request(first,{kind:'vote',yes:false}),changed=await s.alTaghiaAct.run(changedRequest);assert.equal(changed.personal.vote,false);assert.ok(changed.personal.version>initial.personal.version);
  // Resume proves this caller's exact accepted operation without replaying a decision.
  const resumed=await s.alTaghiaEnterRoom.run({auth:first.auth,data:{...first.c,guest:true}});
  assert.equal(resumed.seat,first.seat);assert.equal(resumed.lastOperation,changedRequest.data.id);assert.equal(resumed.nextSequence,changed.sequence+1);
  await assert.rejects(s.alTaghiaEnterRoom.run({auth:first.auth,data:{...first.c,device:hex(),guest:true}}),e=>e.details?.reason==='device');
  const requests=await Promise.all(players.slice(1,-1).map(p=>request(p,{kind:'vote',yes:true})));
  const receipts=await Promise.all(requests.map(r=>s.alTaghiaAct.run(r)));
  receipts.forEach((r,i)=>{assert.equal(r.personal.seat,players[i+1].seat);assert.equal(r.personal.vote,true);assert.deepEqual(Object.keys(r).sort(),['personal','sequence','version']);assert.equal(r.personal.version,r.version);assert.equal(Object.hasOwn(r.personal,'votes'),false);assert.equal(Object.hasOwn(r.personal,'roles'),false);});
  board=(await boardRef.get()).data();assert.equal(board.phase,'vote');assert.equal(board.ballots,null);assert.equal(board.voted.length,count-1);
  const retry=await s.alTaghiaAct.run(changedRequest);assert.equal(retry.sequence,changed.sequence);assert.equal(retry.personal.vote,false);assert.equal((await boardRef.get()).get('version'),board.version);
  const bad={...await request(first,{kind:'vote',yes:true})};bad.data.device=hex();await assert.rejects(s.alTaghiaAct.run(bad),e=>e.details?.reason==='device');
  const final=await act(players.at(-1),{kind:'vote',yes:true});board=(await boardRef.get()).data();assert.equal(board.phase,'results');assert.equal(board.ballots.length,count);assert.equal(board.ballots.filter(v=>!v.yes).length,1);assert.equal(final.personal.vote,null);
  assert.deepEqual(final.personal,await s.alTaghiaReadPersonal.run({auth:players.at(-1).auth,data:{...players.at(-1).c,epoch:board.epoch}}));
  await act(host,{kind:'advance'});const own=await s.alTaghiaReadPersonal.run({auth:president.auth,data:president.c});assert.equal(own.hand.length,3);
  const discarded=await act(president,{kind:'discard',index:0});assert.equal(discarded.personal.hand.length,0);assert.equal(discarded.personal.seat,president.seat);
  const close=await act(host,{kind:'close'});assert.equal(Object.hasOwn(close,'personal'),false);assert.equal((await subscriptionRef(user.localId,'al-taghia').get()).data().grants[0].remaining,4);
 }}finally{if(saved.exists)await saved.ref.set(saved.data());else await saved.ref.delete();}
});
