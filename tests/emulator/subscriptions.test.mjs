import {test,before} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
Object.assign(process.env,{GCLOUD_PROJECT:'demo-laboon-local',FIRESTORE_EMULATOR_HOST:'127.0.0.1:8080',FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9099'});
const {initializeApp}=await import('firebase-admin/app');
const {getFirestore}=await import('firebase-admin/firestore');
const {getAuth}=await import('firebase-admin/auth');
const admin=initializeApp({projectId:'demo-laboon-local'},`subscriptions-${randomUUID()}`);const db=getFirestore(admin);
const {codeHash,digest,subscriptionRef}=await import('../../functions/lib/subscription-service.js');
const {beginMatch,authorizeMatch,completeMatch}=await import('../../functions/lib/match-entitlement-service.js');
const {DAY_MS,addGrant}=await import('../../functions/lib/entitlement-policy.js');
const gameA='subscription-fixture-a';const gameB='subscription-fixture-b';
async function call(name,account,data={}){
  const r=await fetch(`http://127.0.0.1:5001/demo-laboon-local/europe-west1/${name}`,{method:'POST',headers:{'Content-Type':'application/json',...(account?{Authorization:`Bearer ${account.idToken}`}:{})},body:JSON.stringify({data:{...data,...(account?{sessionSecret:account.secret}:{})}})});return r.json();
}
async function user(){
  const r=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=local-test-only',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:`subscription-${randomUUID()}@example.test`,password:`Test-only-${randomUUID()}`,returnSecureToken:true})});
  const account=await r.json();assert.ok(account.idToken,JSON.stringify(account));account.secret=randomBytes(32).toString('hex');assert.ok((await call('startAccountSession',account,{secret:account.secret,operationId:randomUUID()})).result);return account;
}
async function code(overrides={}){
  const value=`LB-${randomBytes(16).toString('hex').toUpperCase()}`;
  await db.doc(`activationCodes/${codeHash(value)}`).set({status:'unused',gameIds:[gameA],durationDays:30,attempts:null,activationExpiresAt:null,batchId:'local-fixture-only',createdAt:Date.now()-3*DAY_MS,...overrides});return value;
}
async function preview(account,value){const response=await call('previewActivationCode',account,{code:value});assert.ok(response.result,JSON.stringify(response));return response.result;}
async function activate(account,value){const proof=await preview(account,value);const result=await call('redeemActivationCode',account,{code:value,previewId:proof.previewId,operationId:randomUUID()});assert.ok(result.result,JSON.stringify(result));return result.result;}
async function record(account,id=gameA){return(await subscriptionRef(account.localId,id).get()).data();}
before(async()=>{for(const [id,name] of [[gameA,'اختبار الاشتراك أ'],[gameB,'اختبار الاشتراك ب']])await db.doc(`games/${id}`).set({name,enabled:true,maxMatchMinutes:60,testOnly:true});});
test('preview is read-only for entitlement and activation needs a current confirmation',async()=>{
  const account=await user();const value=await code();const before=Date.now();const proof=await preview(account,value);
  assert.equal(await record(account),undefined);assert.equal(proof.games[0].gameName,'اختبار الاشتراك أ');
  assert.equal((await call('redeemActivationCode',account,{code:value,previewId:randomUUID(),operationId:randomUUID()})).error.status,'FAILED_PRECONDITION');
  const op=randomUUID();const result=await call('redeemActivationCode',account,{code:value.toLowerCase(),previewId:proof.previewId,operationId:op});assert.ok(result.result,JSON.stringify(result));
  assert.ok(result.result.activatedAt>=before);assert.equal(result.result.games[0].endsAt,result.result.activatedAt+30*DAY_MS);
  const retry=await call('redeemActivationCode',account,{code:value,previewId:proof.previewId,operationId:op});assert.deepEqual(retry.result,result.result);
  assert.equal((await call('redeemActivationCode',account,{code:value,previewId:proof.previewId,operationId:randomUUID()})).error.status,'FAILED_PRECONDITION');
  assert.equal((await record(account)).grants.length,1);
  const logs=await db.collection('auditLogs').where('actorUid','==',account.localId).get();assert.equal(logs.docs.filter(doc=>doc.data().action==='code.redeemed').length,1);
});
test('two users racing for a code produce exactly one grant and one redemption',async()=>{
  const a=await user();const b=await user();const value=await code();const [pa,pb]=await Promise.all([preview(a,value),preview(b,value)]);
  const responses=await Promise.all([[a,pa],[b,pb]].map(([account,proof])=>call('redeemActivationCode',account,{code:value,previewId:proof.previewId,operationId:randomUUID()})));
  assert.equal(responses.filter(r=>r.result).length,1);assert.equal(responses.filter(r=>r.error?.status==='FAILED_PRECONDITION').length,1);
  assert.equal((await Promise.all([record(a),record(b)])).filter(Boolean).length,1);assert.ok((await db.doc(`codeRedemptions/${codeHash(value)}`).get()).exists);
});
test('same-user concurrent retries debit the code once',async()=>{
  const a=await user();const value=await code({attempts:5});const proof=await preview(a,value);const input={code:value,previewId:proof.previewId,operationId:randomUUID()};
  const responses=await Promise.all([call('redeemActivationCode',a,input),call('redeemActivationCode',a,input)]);assert.ok(responses.every(r=>r.result),JSON.stringify(responses));assert.deepEqual(responses[0],responses[1]);assert.equal((await record(a)).grants.length,1);
});
test('disabled, expired, used and nonexistent codes fail without leaking which condition applied',async()=>{
  const a=await user();const values=await Promise.all([code({status:'disabled'}),code({activationExpiresAt:Date.now()-1}),code({status:'redeemed'})]);values.push(`LB-${randomBytes(16).toString('hex')}`);
  const responses=await Promise.all(values.map(value=>call('previewActivationCode',a,{code:value})));
  assert.ok(responses.every(r=>r.error?.status==='FAILED_PRECONDITION'));assert.equal(new Set(responses.map(r=>r.error.message)).size,1);assert.equal(await record(a),undefined);
  assert.equal((await call('previewActivationCode',a,{code:'bad'})).error.status,'INVALID_ARGUMENT');
});
test('changed code terms and expired previews require a fresh confirmation',async()=>{
  const a=await user();const value=await code();const proof=await preview(a,value);
  await db.doc(`activationCodes/${codeHash(value)}`).update({durationDays:1});
  assert.equal((await call('redeemActivationCode',a,{code:value,previewId:proof.previewId,operationId:randomUUID()})).error.status,'FAILED_PRECONDITION');
  const next=await preview(a,value);await db.doc(`activationPreviews/${digest(a.localId)}-${codeHash(value)}`).update({expiresAt:Date.now()-1});
  assert.equal((await call('redeemActivationCode',a,{code:value,previewId:next.previewId,operationId:randomUUID()})).error.status,'FAILED_PRECONDITION');assert.equal(await record(a),undefined);
});
test('multi-game activation extends each game independently and rolls back if one game is paused',async()=>{
  const a=await user();const now=Date.now();
  for(const [id,days] of [[gameA,2],[gameB,5]])await subscriptionRef(a.localId,id).set(addGrant(undefined,id,id,'old',days,null,now));
  const value=await code({gameIds:[gameA,gameB],durationDays:3,attempts:2});await activate(a,value);
  assert.equal((await record(a,gameA)).timeEndsAt,now+5*DAY_MS);assert.equal((await record(a,gameB)).timeEndsAt,now+8*DAY_MS);
  const b=await user();const value2=await code({gameIds:[gameA,gameB]});const proof=await preview(b,value2);await db.doc(`games/${gameB}`).update({enabled:false});
  try{assert.equal((await call('redeemActivationCode',b,{code:value2,previewId:proof.previewId,operationId:randomUUID()})).error.status,'FAILED_PRECONDITION');assert.equal(await record(b),undefined);assert.equal((await db.doc(`activationCodes/${codeHash(value2)}`).get()).data().status,'unused');}
  finally{await db.doc(`games/${gameB}`).update({enabled:true});}
});
test('expired subscriptions restart now and attempts-only grants add without extending old temporary credits',async()=>{
  const a=await user();const old=addGrant(undefined,gameA,gameA,'old',1,4,Date.now()-2*DAY_MS);await subscriptionRef(a.localId,gameA).set(old);
  const result=await activate(a,await code({durationDays:2,attempts:3}));assert.equal(result.games[0].endsAt,result.activatedAt+2*DAY_MS);assert.equal(result.games[0].remainingAttempts,3);
  const temporaryExpiry=(await record(a)).grants[0].expiresAt;
  await activate(a,await code({durationDays:null,attempts:2}));assert.equal((await record(a)).grants[0].expiresAt,temporaryExpiry);
  const view=(await call('listMySubscriptions',a)).result.items[0];assert.equal(view.remainingAttempts,5);assert.equal(view.endsAt,null);
});
test('match starts consume once, retries resume, concurrent starts respect one active match',async()=>{
  const a=await user();await activate(a,await code({durationDays:null,attempts:3}));
  const op=randomUUID();const input={gameId:gameA,operationId:op};
  const permits=await Promise.all([beginMatch(a.localId,a.secret,input),beginMatch(a.localId,a.secret,input)]);assert.equal(permits[0].matchId,permits[1].matchId);assert.equal((await record(a)).grants[0].remaining,2);
  await assert.rejects(()=>beginMatch(a.localId,a.secret,{gameId:gameA,operationId:randomUUID()}),e=>e.code==='already-exists');
  await completeMatch(a.localId,a.secret,permits[0].matchId);await completeMatch(a.localId,a.secret,permits[0].matchId);
  const starts=await Promise.allSettled([randomUUID(),randomUUID()].map(operationId=>beginMatch(a.localId,a.secret,{gameId:gameA,operationId})));
  assert.equal(starts.filter(s=>s.status==='fulfilled').length,1);assert.equal((await record(a)).grants[0].remaining,1);
});
test('subscription expiry permits finishing an existing match, but never starting another; permits have a hard TTL',async()=>{
  const a=await user();await activate(a,await code({durationDays:1,attempts:2}));const permit=await beginMatch(a.localId,a.secret,{gameId:gameA,operationId:randomUUID()});
  const saved=await record(a);saved.grants[0].expiresAt=Date.now()-1;saved.timeEndsAt=Date.now()-1;await subscriptionRef(a.localId,gameA).set(saved);
  assert.equal((await authorizeMatch(a.localId,a.secret,permit.matchId)).status,'active');
  const b=await user();await assert.rejects(()=>authorizeMatch(b.localId,b.secret,permit.matchId),e=>e.code==='permission-denied');
  await completeMatch(a.localId,a.secret,permit.matchId);
  await assert.rejects(()=>beginMatch(a.localId,a.secret,{gameId:gameA,operationId:randomUUID()}),e=>e.code==='permission-denied');
  await activate(a,await code());const next=await beginMatch(a.localId,a.secret,{gameId:gameA,operationId:randomUUID()});
  assert.equal(next.expiresAt-next.startedAt,60*60_000);await db.doc(`gameSessions/${next.matchId}`).update({expiresAt:Date.now()-1});
  await assert.rejects(()=>authorizeMatch(a.localId,a.secret,next.matchId),e=>e.code==='failed-precondition');
});
test('subscription pagination is owner-scoped and reads do not consume attempts',async()=>{
  const a=await user();const b=await user();const now=Date.now();
  const batch=db.batch();for(let i=0;i<21;i++){const id=`pagination-${String(i).padStart(2,'0')}`;batch.set(subscriptionRef(a.localId,id),addGrant(undefined,id,id,'fixture',null,2,now));batch.set(db.doc(`games/${id}`),{enabled:true,testOnly:true});}await batch.commit();
  const first=(await call('listMySubscriptions',a)).result;assert.equal(first.items.length,20);assert.ok(first.nextCursor);
  const second=(await call('listMySubscriptions',a,{cursor:first.nextCursor})).result;assert.equal(second.items.length,1);assert.equal(second.nextCursor,null);assert.equal(first.items[0].remainingAttempts,2);
  assert.equal((await call('listMySubscriptions',b,{uid:a.localId})).result.items.length,0);
  assert.equal((await call('listMySubscriptions',a,{cursor:'../../users'})).error.status,'INVALID_ARGUMENT');
});
test('all activation and entitlement calls reject missing identity, wrong secrets and disabled users',async()=>{
  const a=await user();const value=await code();
  assert.equal((await call('previewActivationCode',null,{code:value})).error.status,'UNAUTHENTICATED');
  assert.equal((await call('previewActivationCode',{...a,secret:randomBytes(32).toString('hex')},{code:value})).error.status,'UNAUTHENTICATED');
  await getAuth(admin).updateUser(a.localId,{disabled:true});assert.ok((await call('listMySubscriptions',a)).error);assert.ok((await call('previewActivationCode',a,{code:value})).error);
});
test('replacing the application session revokes preview, activation and match access from the previous device',async()=>{
  const a=await user();await activate(a,await code({attempts:2}));const permit=await beginMatch(a.localId,a.secret,{gameId:gameA,operationId:randomUUID()});
  const value=await code();const proof=await preview(a,value);const nextSecret=randomBytes(32).toString('hex');
  assert.ok((await call('startAccountSession',a,{secret:nextSecret,operationId:randomUUID()})).result);
  assert.equal((await call('previewActivationCode',a,{code:value})).error.status,'UNAUTHENTICATED');
  assert.equal((await call('redeemActivationCode',a,{code:value,previewId:proof.previewId,operationId:randomUUID()})).error.status,'UNAUTHENTICATED');
  assert.equal((await call('listMySubscriptions',a)).error.status,'UNAUTHENTICATED');
  await assert.rejects(()=>authorizeMatch(a.localId,a.secret,permit.matchId),e=>e.code==='unauthenticated');
  a.secret=nextSecret;assert.equal((await authorizeMatch(a.localId,a.secret,permit.matchId)).status,'active');
});
test('rejected code attempts consume the per-UID rate budget',async()=>{
  const a=await user();const missing=`LB-${randomBytes(16).toString('hex')}`;
  for(let i=0;i<10;i++)assert.equal((await call('previewActivationCode',a,{code:missing})).error.status,'FAILED_PRECONDITION');
  assert.equal((await call('previewActivationCode',a,{code:missing})).error.status,'RESOURCE_EXHAUSTED');
});
