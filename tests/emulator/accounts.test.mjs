import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes,randomUUID } from 'node:crypto';
process.env.GCLOUD_PROJECT='demo-laboon-local';
process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST='127.0.0.1:9099';
const {initializeApp}=await import('firebase-admin/app');
const {getFirestore,Timestamp}=await import('firebase-admin/firestore');
const {getAuth}=await import('firebase-admin/auth');
const admin=initializeApp({projectId:'demo-laboon-local'},`test-${randomUUID()}`);
const db=getFirestore(admin);
const secret=()=>randomBytes(32).toString('hex');
async function auth(method,body){const r=await fetch(`http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:${method}?key=local-test-only`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return r.json();}
async function user(){const email=`test-${randomUUID()}@example.test`;const password=`Test-only-${randomUUID()}`;const account=await auth('signUp',{email,password,returnSecureToken:true});assert.ok(account.idToken);return {...account,email,password};}
async function call(name,token,data){const r=await fetch(`http://127.0.0.1:5001/demo-laboon-local/europe-west1/${name}`,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify({data})});return r.json();}
async function session(account){const data={secret:secret(),operationId:randomUUID()};const result=await call('startAccountSession',account.idToken,data);assert.ok(result.result,JSON.stringify(result));return {...data,...result.result};}
test('callable endpoint accepts browser preflight before authentication request',async()=>{
  const r=await fetch('http://127.0.0.1:5001/demo-laboon-local/europe-west1/startAccountSession',{method:'OPTIONS',headers:{Origin:'http://127.0.0.1:5173','Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization,content-type'}});
  assert.equal(r.status,204);assert.equal(r.headers.get('access-control-allow-origin'),'http://127.0.0.1:5173');
});
test('form accounts can use their session without email verification; reset remains available',async()=>{
  const a=await user();
  const signed=await auth('signInWithPassword',{email:a.email,password:a.password,returnSecureToken:true});assert.equal(signed.localId,a.localId);
  assert.ok((await auth('signInWithPassword',{email:a.email,password:'incorrect',returnSecureToken:true})).error);
  assert.equal((await auth('sendOobCode',{requestType:'PASSWORD_RESET',email:a.email})).email,a.email);
  const s=await session(a);
  const profile=await call('getAccount',signed.idToken,{sessionSecret:s.secret});
  assert.equal(profile.result.uid,a.localId);
  assert.equal(profile.result.emailVerified,false,'Unverified Firebase metadata must not block login or be falsified');
  const codes=await(await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-laboon-local/oobCodes')).json();
  assert.equal(codes.oobCodes.some(c=>c.email===a.email&&c.requestType==='VERIFY_EMAIL'),false);
  const reset=codes.oobCodes.find(c=>c.email===a.email&&c.requestType==='PASSWORD_RESET');assert.ok(reset);
  const newPassword=`New-test-only-${randomUUID()}`;
  assert.ok(!(await auth('resetPassword',{oobCode:reset.oobCode,newPassword})).error);
  assert.ok((await auth('signInWithPassword',{email:a.email,password:newPassword,returnSecureToken:true})).idToken);
});
test('protected calls require identity and current secret; a new device invalidates previous session',async()=>{
  const a=await user();const first=await session(a);
  assert.equal((await call('getAccount',a.idToken,{sessionSecret:first.secret})).result.uid,a.localId);
  assert.ok((await call('getAccount',a.idToken,{})).error);
  assert.ok((await call('getAccount',null,{sessionSecret:first.secret})).error);
  const b=await user();assert.ok((await call('getAccount',b.idToken,{sessionSecret:first.secret})).error);
  const second=await session(a);
  assert.ok((await call('getAccount',a.idToken,{sessionSecret:first.secret})).error);
  assert.equal((await call('getAccount',a.idToken,{sessionSecret:second.secret})).result.uid,a.localId);
  const signal=(await db.doc(`sessionSignals/${a.localId}`).get()).data();assert.equal(signal.version,second.version);assert.ok(!('secret' in signal));assert.ok(!('secretHash' in signal));
  const stored=(await db.doc(`accountSessions/${a.localId}`).get()).data();assert.notEqual(stored.secretHash,second.secret);assert.ok(!('secret' in stored));
});
test('simultaneous sign-ins leave exactly one accepted session',async()=>{
  const a=await user();const [first,second]=await Promise.all([session(a),session(a)]);
  const results=await Promise.all([first,second].map(s=>call('getAccount',a.idToken,{sessionSecret:s.secret})));
  assert.equal(results.filter(r=>r.result).length,1);assert.equal(results.filter(r=>r.error).length,1);
});
test('session creation retry is idempotent, logout and expiration enforced on server',async()=>{
  const a=await user();const s=await session(a);
  const retry=await call('startAccountSession',a.idToken,{secret:s.secret,operationId:s.operationId});assert.equal(retry.result.version,s.version);
  assert.equal((await db.doc(`accountSessions/${a.localId}`).get()).data().windowCount,1);
  assert.ok((await call('endAccountSession',a.idToken,{sessionSecret:s.secret})).result.ended);
  assert.ok((await call('getAccount',a.idToken,{sessionSecret:s.secret})).error);
  const next=await session(a);await db.doc(`accountSessions/${a.localId}`).update({expiresAt:Timestamp.fromMillis(Date.now()-1000)});
  assert.ok((await call('getAccount',a.idToken,{sessionSecret:next.secret})).error);
});
test('disabled accounts cannot create or use sessions',async()=>{
  const a=await user();const s=await session(a);
  await getAuth(admin).updateUser(a.localId,{disabled:true});
  assert.ok((await call('getAccount',a.idToken,{sessionSecret:s.secret})).error);
  assert.ok((await call('startAccountSession',a.idToken,{secret:secret(),operationId:randomUUID()})).error);
});
test('stale Firebase authentication cannot create a new application session',async()=>{
  const a=await user();
  const {startSession}=await import('../../functions/lib/session-service.js');
  await assert.rejects(()=>startSession(a.localId,Math.floor(Date.now()/1000)-600,{secret:secret(),operationId:randomUUID()}),error=>error.code==='unauthenticated');
});
test('rapid session creation is rate limited per UID',async()=>{
  const a=await user();
  for(let i=0;i<8;i++)await session(a);
  const rejected=await call('startAccountSession',a.idToken,{secret:secret(),operationId:randomUUID()});
  assert.equal(rejected.error.status,'RESOURCE_EXHAUSTED');
});
