import {test,before} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
Object.assign(process.env,{GCLOUD_PROJECT:'demo-laboon-local',FIRESTORE_EMULATOR_HOST:'127.0.0.1:8080',FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9099'});
const {initializeApp}=await import('firebase-admin/app');const {getFirestore}=await import('firebase-admin/firestore');const {getAuth}=await import('firebase-admin/auth');
const admin=initializeApp({projectId:'demo-laboon-local'},`rooms-${randomUUID()}`);const db=getFirestore(admin);
const {subscriptionRef,digest}=await import('../../functions/lib/subscription-service.js');const {addGrant}=await import('../../functions/lib/entitlement-policy.js');
const {requireActiveGameSessionInTransaction}=await import('../../functions/lib/game-session-service.js');
const roomGame='room-fixture';const directGame='direct-fixture';const teamGame='teams-fixture';
async function call(name,account,data={}){const r=await fetch(`http://127.0.0.1:5001/demo-laboon-local/europe-west1/${name}`,{method:'POST',headers:{'Content-Type':'application/json',...(account?{Authorization:`Bearer ${account.idToken}`}:{})},body:JSON.stringify({data:{...data,...(account?{sessionSecret:account.secret}:{})}})});return r.json();}
async function user(){const password=`Fixture-${randomUUID()}`;const r=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fixture-only',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:`room-${randomUUID()}@example.test`,password,returnSecureToken:true})});const account=await r.json();assert.ok(account.idToken,JSON.stringify(account));await getAuth(admin).updateUser(account.localId,{displayName:'اختبار محلي'});account.secret=randomBytes(32).toString('hex');assert.ok((await call('startAccountSession',account,{secret:account.secret,operationId:randomUUID()})).result);return account;}
async function grant(account,game=roomGame){await subscriptionRef(account.localId,game).set(addGrant(undefined,game,game,'fixture',30,5,Date.now()));}
async function create(account,game=roomGame,overrides={}){const result=await call('createGameSession',account,{gameId:game,operationId:randomUUID(),...overrides});assert.ok(result.result,JSON.stringify(result));return result.result;}
async function join(account,room){const result=await call('joinGameRoom',account,{inviteCode:room.inviteCode,gameId:room.gameId});assert.ok(result.result,JSON.stringify(result));return result.result;}
async function remaining(account,game=roomGame){return(await subscriptionRef(account.localId,game).get()).data().grants.reduce((n,g)=>n+(g.remaining??0),0);}
const lock=(account,game=roomGame)=>db.doc(`activeSessionLocks/${digest(`${account.localId}:${game}`)}`);
before(async()=>{for(const [id,config] of [[roomGame,{sessionMode:'room',minParticipants:2,maxParticipants:2,waitingMinutes:10}],[directGame,{sessionMode:'direct',maxParticipants:1,minParticipants:1}],[teamGame,{sessionMode:'room',minParticipants:2,maxParticipants:4,teamCount:2}]])await db.doc(`games/${id}`).set({name:`اختبار محلي ${id}`,enabled:true,maxMatchMinutes:45,testOnly:true,...config});});
test('direct games start without rooms, consume once and retain their identity after reload',async()=>{
  const a=await user();await grant(a,directGame);const op=randomUUID();const first=await create(a,directGame,{operationId:op,expiresAt:Date.now()+999_999_999,uid:'forged-owner'});
  assert.equal(first.mode,'direct');assert.equal(first.status,'active');assert.equal(first.expiresAt-first.startedAt,45*60_000);assert.equal(first.inviteCode,undefined);assert.equal(await remaining(a,directGame),4);
  const retry=await create(a,directGame,{operationId:op});assert.equal(retry.sessionId,first.sessionId);assert.equal(await remaining(a,directGame),4);
  assert.equal((await call('getGameSession',a,{sessionId:first.sessionId})).result.owner,true);
  assert.equal((await call('listMyGameSessions',a)).result.items[0].sessionId,first.sessionId);
  await call('finishGameSession',a,{sessionId:first.sessionId,action:'complete'});assert.equal((await call('finishGameSession',a,{sessionId:first.sessionId,action:'complete'})).result.status,'completed');
});
test('waiting room creation reserves a lock but only actual start consumes a credit',async()=>{
  const host=await user();const guest=await user();await grant(host);const op=randomUUID();const room=await create(host,roomGame,{operationId:op});assert.equal(room.status,'waiting');assert.equal(await remaining(host),5);assert.equal(room.inviteCode.length,32);
  assert.equal((await create(host,roomGame,{operationId:op})).inviteCode,room.inviteCode);
  assert.equal((await call('startGameRoom',host,{sessionId:room.sessionId})).error.status,'FAILED_PRECONDITION');
  const joined=await join(guest,room);assert.equal(joined.inviteCode,undefined);assert.equal(joined.participantCount,2);assert.equal(await remaining(host),5);
  const starts=await Promise.all([call('startGameRoom',host,{sessionId:room.sessionId}),call('startGameRoom',host,{sessionId:room.sessionId})]);assert.ok(starts.every(r=>r.result),JSON.stringify(starts));assert.equal(await remaining(host),4);
  assert.equal((await join(guest,room)).status,'active');
  assert.equal((await call('joinGameRoom',await user(),{inviteCode:room.inviteCode,gameId:roomGame})).error.status,'FAILED_PRECONDITION');
});
test('joining requires the invitation game ID and rejects a link for another game',async()=>{
  const host=await user();const guest=await user();await grant(host);const room=await create(host);
  assert.equal((await call('joinGameRoom',guest,{inviteCode:room.inviteCode})).error.status,'INVALID_ARGUMENT');
  assert.equal((await call('joinGameRoom',guest,{inviteCode:room.inviteCode,gameId:directGame})).error.status,'FAILED_PRECONDITION');
  assert.equal((await call('joinGameRoom',guest,{inviteCode:room.inviteCode,gameId:roomGame})).result.participantCount,2);
});
test('concurrent room creation and concurrent joins cannot exceed owner or capacity limits',async()=>{
  const host=await user();await grant(host);const creations=await Promise.all([randomUUID(),randomUUID()].map(operationId=>call('createGameSession',host,{gameId:roomGame,operationId})));assert.equal(creations.filter(r=>r.result).length,1);assert.equal(creations.filter(r=>r.error?.status==='ALREADY_EXISTS').length,1);
  const room=creations.find(r=>r.result).result;const a=await user();const b=await user();const joins=await Promise.all([a,b].map(account=>call('joinGameRoom',account,{inviteCode:room.inviteCode,gameId:roomGame})));assert.equal(joins.filter(r=>r.result).length,1);assert.equal(joins.filter(r=>r.error).length,1);
  const winner=joins[0].result?a:b;assert.equal((await join(winner,room)).participantCount,2);assert.equal((await call('getGameSession',host,{sessionId:room.sessionId})).result.participants.length,2);
});
test('team assignment and host-only transitions are enforced before starting',async()=>{
  const host=await user();const guest=await user();await grant(host,teamGame);const room=await create(host,teamGame);await join(guest,room);
  assert.equal((await call('startGameRoom',host,{sessionId:room.sessionId})).error.status,'FAILED_PRECONDITION');
  for(const [name,input] of [['assignGameSessionTeam',{participantUid:guest.localId,team:0}],['startGameRoom',{}],['finishGameSession',{action:'close'}]])assert.equal((await call(name,guest,{sessionId:room.sessionId,...input})).error.status,'PERMISSION_DENIED');
  assert.equal((await call('assignGameSessionTeam',host,{sessionId:room.sessionId,participantUid:guest.localId,team:3})).error.status,'FAILED_PRECONDITION');
  for(const [account,team] of [[host,0],[guest,1]])assert.ok((await call('assignGameSessionTeam',host,{sessionId:room.sessionId,participantUid:account.localId,team})).result);
  assert.equal((await call('startGameRoom',host,{sessionId:room.sessionId})).result.status,'active');assert.equal(await remaining(host,teamGame),4);
  assert.equal((await call('assignGameSessionTeam',host,{sessionId:room.sessionId,participantUid:guest.localId,team:0})).error.status,'FAILED_PRECONDITION');
});
test('expired waiting rooms release their lock without charge and cannot delete a replacement lock',async()=>{
  const a=await user();await grant(a);const old=await create(a);await db.doc(`gameSessions/${old.sessionId}`).update({expiresAt:Date.now()-1});
  assert.equal((await call('getGameSession',a,{sessionId:old.sessionId})).result.status,'expired');assert.equal((await lock(a).get()).exists,false);assert.equal(await remaining(a),5);
  const next=await create(a);await call('getGameSession',a,{sessionId:old.sessionId});assert.equal((await lock(a).get()).data().matchId,next.sessionId);
  assert.equal((await call('joinGameRoom',await user(),{inviteCode:old.inviteCode,gameId:roomGame})).error.status,'FAILED_PRECONDITION');
});
test('stale lock expiry is reconciled during creation without a separate cleanup job',async()=>{
  const a=await user();await grant(a);const old=await create(a);await db.doc(`gameSessions/${old.sessionId}`).update({expiresAt:Date.now()-1});await lock(a).update({expiresAt:Date.now()-1});
  const next=await create(a);assert.notEqual(next.sessionId,old.sessionId);assert.equal((await db.doc(`gameSessions/${old.sessionId}`).get()).data().status,'expired');assert.equal((await lock(a).get()).data().matchId,next.sessionId);
});
test('joining another owners room does not consume the participants own room limit',async()=>{
  const a=await user();const b=await user();await grant(a);await grant(b);const own=await create(b);const other=await create(a);await join(b,other);
  assert.equal((await lock(b).get()).data().matchId,own.sessionId);assert.equal((await call('listMyGameSessions',b)).result.items.length,2);
  assert.equal((await call('leaveGameRoom',b,{sessionId:own.sessionId})).error.status,'FAILED_PRECONDITION');
  assert.equal((await call('leaveGameRoom',b,{sessionId:other.sessionId})).result.left,true);assert.equal((await call('leaveGameRoom',b,{sessionId:other.sessionId})).result.left,true);
  assert.equal((await call('getGameSession',b,{sessionId:other.sessionId})).error.status,'PERMISSION_DENIED');assert.equal((await join(b,other)).participantCount,2);assert.equal(await remaining(b),5);
});
test('membership protects room details and invite codes never leak through participant or list responses',async()=>{
  const host=await user();const member=await user();const outsider=await user();await grant(host);const room=await create(host);const joined=await join(member,room);
  assert.equal(joined.inviteCode,undefined);assert.ok(joined.participants.every(p=>!('email' in p)&&!('idToken' in p)&&!('secret' in p)));
  assert.equal((await call('getGameSession',outsider,{sessionId:room.sessionId})).error.status,'PERMISSION_DENIED');
  assert.equal((await call('getGameSession',null,{sessionId:room.sessionId})).error.status,'UNAUTHENTICATED');
  assert.equal((await call('listMyGameSessions',outsider,{uid:host.localId})).result.items.length,0);
  assert.equal((await call('listMyGameSessions',member)).result.items[0].inviteCode,undefined);
});
test('subscription and game availability are rechecked at start; existing matches can finish after expiry or pause',async()=>{
  const host=await user();const guest=await user();await grant(host);const room=await create(host);await join(guest,room);
  const record=(await subscriptionRef(host.localId,roomGame).get()).data();const expired={...record,timeEndsAt:Date.now()-1,grants:record.grants.map(g=>({...g,expiresAt:Date.now()-1}))};await subscriptionRef(host.localId,roomGame).set(expired);
  assert.equal((await call('startGameRoom',host,{sessionId:room.sessionId})).error.status,'PERMISSION_DENIED');await subscriptionRef(host.localId,roomGame).set(record);
  await db.doc(`games/${roomGame}`).update({enabled:false});try{assert.equal((await call('startGameRoom',host,{sessionId:room.sessionId})).error.status,'FAILED_PRECONDITION');}finally{await db.doc(`games/${roomGame}`).update({enabled:true});}
  assert.ok((await call('startGameRoom',host,{sessionId:room.sessionId})).result);await subscriptionRef(host.localId,roomGame).set(expired);await db.doc(`games/${roomGame}`).update({enabled:false});
  try{await db.runTransaction(tx=>requireActiveGameSessionInTransaction(tx,guest.localId,guest.secret,room.sessionId));assert.equal((await call('finishGameSession',host,{sessionId:room.sessionId,action:'complete'})).result.status,'completed');assert.equal((await call('createGameSession',host,{gameId:roomGame,operationId:randomUUID()})).error.status,'FAILED_PRECONDITION');}finally{await db.doc(`games/${roomGame}`).update({enabled:true});}
});
test('closing before start is free, closing after start does not refund, and closed sessions cannot restart',async()=>{
  const host=await user();const guest=await user();await grant(host);const waiting=await create(host);
  assert.equal((await call('finishGameSession',host,{sessionId:waiting.sessionId,action:'complete'})).error.status,'FAILED_PRECONDITION');
  assert.equal((await call('finishGameSession',host,{sessionId:waiting.sessionId,action:'close'})).result.status,'closed');assert.equal(await remaining(host),5);
  const active=await create(host);await join(guest,active);await call('startGameRoom',host,{sessionId:active.sessionId});await call('finishGameSession',host,{sessionId:active.sessionId,action:'close'});assert.equal(await remaining(host),4);
  assert.equal((await call('startGameRoom',host,{sessionId:active.sessionId})).error.status,'FAILED_PRECONDITION');
  await assert.rejects(()=>db.runTransaction(tx=>requireActiveGameSessionInTransaction(tx,guest.localId,guest.secret,active.sessionId)),e=>e.code==='failed-precondition');
});
test('active permits have a hard expiry and membership cannot bypass it',async()=>{
  const host=await user();const guest=await user();await grant(host);const room=await create(host);await join(guest,room);await call('startGameRoom',host,{sessionId:room.sessionId});
  await db.doc(`gameSessions/${room.sessionId}`).update({expiresAt:Date.now()-1});
  await assert.rejects(()=>db.runTransaction(tx=>requireActiveGameSessionInTransaction(tx,guest.localId,guest.secret,room.sessionId)),e=>e.code==='failed-precondition');
  assert.equal((await call('getGameSession',guest,{sessionId:room.sessionId})).result.status,'expired');assert.equal((await lock(host).get()).exists,false);
});
test('a current device may resume while the replaced device and disabled users are rejected',async()=>{
  const host=await user();const guest=await user();await grant(host);const room=await create(host);await join(guest,room);const oldSecret=host.secret;const nextSecret=randomBytes(32).toString('hex');
  assert.ok((await call('startAccountSession',host,{secret:nextSecret,operationId:randomUUID()})).result);
  for(const name of ['getGameSession','startGameRoom','finishGameSession'])assert.equal((await call(name,host,{sessionId:room.sessionId,action:'close'})).error.status,'UNAUTHENTICATED');
  host.secret=nextSecret;assert.equal((await call('getGameSession',host,{sessionId:room.sessionId})).result.status,'waiting');assert.notEqual(host.secret,oldSecret);
  await getAuth(admin).updateUser(guest.localId,{disabled:true});assert.ok((await call('getGameSession',guest,{sessionId:room.sessionId})).error);assert.ok((await call('joinGameRoom',guest,{inviteCode:room.inviteCode,gameId:roomGame})).error);
});
test('one owner can hold independent sessions for two different games',async()=>{
  const host=await user();await grant(host);await grant(host,directGame);const room=await create(host);const direct=await create(host,directGame);
  assert.equal((await lock(host).get()).data().matchId,room.sessionId);assert.equal((await lock(host,directGame).get()).data().matchId,direct.sessionId);assert.equal(await remaining(host),5);assert.equal(await remaining(host,directGame),4);
});
test('history pagination is private, stable and independent of client supplied owner IDs',async()=>{
  const a=await user();const b=await user();const batch=db.batch();const now=Date.now();for(let i=0;i<21;i++){const id=digest(`${a.localId}:${i}`);batch.set(db.doc(`gameSessionMemberships/${a.localId}/sessions/${id}`),{joinedAt:now});batch.set(db.doc(`gameSessions/${id}`),{uid:a.localId,gameId:roomGame,gameName:'fixture history',mode:'room',status:'closed',createdAt:now,expiresAt:now,revision:1,participantCount:1});}await batch.commit();
  const first=(await call('listMyGameSessions',a)).result;assert.equal(first.items.length,20);const second=(await call('listMyGameSessions',a,{cursor:first.nextCursor})).result;assert.equal(second.items.length,1);assert.equal(second.nextCursor,null);assert.equal(new Set([...first.items,...second.items].map(s=>s.sessionId)).size,21);
  assert.equal((await call('listMyGameSessions',b,{cursor:first.nextCursor})).error.status,'INVALID_ARGUMENT');assert.equal((await call('listMyGameSessions',b,{uid:a.localId})).result.items.length,0);
});
test('invalid invites consume the join rate budget and malformed identifiers are rejected',async()=>{
  const a=await user();for(let i=0;i<20;i++)assert.equal((await call('joinGameRoom',a,{inviteCode:'A'.repeat(32),gameId:roomGame})).error.status,'FAILED_PRECONDITION');
  assert.equal((await call('joinGameRoom',a,{inviteCode:'A'.repeat(32),gameId:roomGame})).error.status,'RESOURCE_EXHAUSTED');
  assert.equal((await call('getGameSession',a,{sessionId:'../users'})).error.status,'INVALID_ARGUMENT');assert.equal((await call('joinGameRoom',a,{inviteCode:'short',gameId:roomGame})).error.status,'INVALID_ARGUMENT');
});
