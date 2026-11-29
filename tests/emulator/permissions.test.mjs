import {test,before} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
Object.assign(process.env,{GCLOUD_PROJECT:'demo-laboon-local',FIRESTORE_EMULATOR_HOST:'127.0.0.1:8080',FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9099'});
const {initializeApp}=await import('firebase-admin/app');
const {getFirestore}=await import('firebase-admin/firestore');
const admin=initializeApp({projectId:'demo-laboon-local'},`permissions-${randomUUID()}`);
const db=getFirestore(admin);
const service=await import('../../functions/lib/permission-service.js');
async function call(name,account,data={}){
  const response=await fetch(`http://127.0.0.1:5001/demo-laboon-local/europe-west1/${name}`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${account.idToken}`},body:JSON.stringify({data:{...data,sessionSecret:account.secret}})});
  return response.json();
}
async function user(){
  const response=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=local-test-only',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:`roles-${randomUUID()}@example.test`,password:`Test-only-${randomUUID()}`,returnSecureToken:true})});
  const account=await response.json();assert.ok(account.idToken,JSON.stringify(account));
  account.secret=randomBytes(32).toString('hex');
  const started=await call('startAccountSession',account,{secret:account.secret,operationId:randomUUID()});assert.ok(started.result,JSON.stringify(started));return account;
}
const input=(target,overrides={})=>({targetUid:target.localId,permissions:['accounts.view','games.manage'],gameIds:['permissions-fixture-a'],active:true,expectedRevision:0,operationId:randomUUID(),...overrides});
let root;
before(async()=>{
  // Disposable DEMO emulator only. Reset the two fixed bootstrap fixture documents
  // so this suite can be rerun without changing any cloud configuration.
  await db.doc('platformState/adminBootstrap').delete();
  await db.doc('auditLogs/initial-super-admin').delete();
  root=await user();
  assert.equal((await call('getMyAccess',root)).result.role,'player');
  assert.equal((await db.doc(`adminRoles/${root.localId}`).get()).exists,false);
  await service.bootstrapSuperAdmin(root.localId);
  await db.doc('games/permissions-fixture-a').set({testOnly:true});
  await db.doc('games/permissions-fixture-b').set({testOnly:true});
});
test('bootstrap is explicit, idempotent for the selected UID, and absent from HTTP exports',async()=>{
  assert.equal((await service.bootstrapSuperAdmin(root.localId)).alreadyConfigured,true);
  const other=await user();
  await assert.rejects(()=>service.bootstrapSuperAdmin(other.localId),e=>e.code==='already-exists');
  assert.equal((await call('getMyAccess',other)).result.role,'player');
  const response=await fetch('http://127.0.0.1:5001/demo-laboon-local/europe-west1/bootstrapSuperAdmin');assert.equal(response.status,404);
});
test('root grants only explicit permissions and per-game scope; admins cannot grant roles',async()=>{
  const target=await user();const request=input(target);
  assert.equal((await call('setAdminRole',root,request)).result.revision,1);
  const access=(await call('getMyAccess',target)).result;
  assert.equal(access.role,'admin');assert.deepEqual(access.permissions,['accounts.view','games.manage']);
  await db.runTransaction(tx=>service.requirePermissionInTransaction(tx,target.localId,target.secret,'games.manage','permissions-fixture-a'));
  await assert.rejects(()=>db.runTransaction(tx=>service.requirePermissionInTransaction(tx,target.localId,target.secret,'games.manage','permissions-fixture-b')),e=>e.code==='permission-denied');
  await assert.rejects(()=>db.runTransaction(tx=>service.requirePermissionInTransaction(tx,target.localId,target.secret,'accounts.edit')),e=>e.code==='permission-denied');
  assert.equal((await call('setAdminRole',target,input(root))).error.status,'PERMISSION_DENIED');
  assert.equal((await call('setAdminRole',target,input(target,{expectedRevision:1}))).error.status,'PERMISSION_DENIED');
  assert.equal((await call('setAdminRole',root,input(target,{active:false,expectedRevision:1}))).result.revision,2);
  assert.equal((await call('getMyAccess',target)).result.role,'player');
  await assert.rejects(()=>db.runTransaction(tx=>service.requirePermissionInTransaction(tx,target.localId,target.secret,'accounts.view')),e=>e.code==='permission-denied');
});
test('invalid grants, missing games, self edits, and root-role changes are rejected',async()=>{
  const target=await user();
  for(const overrides of [{permissions:['unknown']},{gameIds:[]},{gameIds:['unregistered-game']},{role:'super-admin'}])assert.equal((await call('setAdminRole',root,input(target,overrides))).error.status,'INVALID_ARGUMENT');
  assert.equal((await call('setAdminRole',root,input(root))).error.status,'FAILED_PRECONDITION');
  await db.doc(`adminRoles/${target.localId}`).set({role:'super-admin',active:true,revision:1});
  assert.equal((await call('setAdminRole',root,input(target,{active:false,expectedRevision:1}))).error.status,'FAILED_PRECONDITION');
});
test('retries are idempotent, conflicting operation IDs and stale revisions fail',async()=>{
  const target=await user();const request=input(target);
  const first=await call('setAdminRole',root,request);assert.ok(first.result,JSON.stringify(first));
  assert.deepEqual((await call('setAdminRole',root,request)).result,first.result);
  assert.equal((await call('setAdminRole',root,{...request,permissions:['accounts.edit']})).error.status,'ALREADY_EXISTS');
  assert.equal((await call('setAdminRole',root,input(target))).error.status,'FAILED_PRECONDITION');
  const concurrent=await Promise.all([input(target,{expectedRevision:1,permissions:['accounts.view']}),input(target,{expectedRevision:1,permissions:['accounts.edit']})].map(value=>call('setAdminRole',root,value)));
  assert.equal(concurrent.filter(r=>r.result).length,1);assert.equal(concurrent.filter(r=>r.error?.status==='FAILED_PRECONDITION').length,1);
  assert.equal((await db.doc(`adminRoles/${target.localId}`).get()).data().revision,2);
  const audit=await db.collection('auditLogs').where('targetUid','==',target.localId).get();assert.equal(audit.size,2);
});
test('disabled accounts and replaced sessions cannot use administrative calls',async()=>{
  const {getAuth}=await import('firebase-admin/auth');
  const target=await user();await getAuth(admin).updateUser(target.localId,{disabled:true});
  assert.equal((await call('setAdminRole',root,input(target))).error.status,'FAILED_PRECONDITION');
  assert.ok((await call('getMyAccess',target)).error);
  const oldSecret=root.secret;
  const nextSecret=randomBytes(32).toString('hex');
  assert.ok((await call('startAccountSession',root,{secret:nextSecret,operationId:randomUUID()})).result);
  assert.ok((await call('getMyAccess',root)).error);
  assert.ok((await call('setAdminRole',root,input(await user()))).error);
  root.secret=nextSecret;assert.equal((await call('getMyAccess',root)).result.role,'super-admin');assert.notEqual(root.secret,oldSecret);
});
