import {describe,test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
Object.assign(process.env,{GCLOUD_PROJECT:'demo-laboon-local',FIRESTORE_EMULATOR_HOST:'127.0.0.1:8080',FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9099'});
const {initializeApp}=await import('firebase-admin/app');const {getFirestore}=await import('firebase-admin/firestore');const {getAuth}=await import('firebase-admin/auth');
const app=initializeApp({projectId:'demo-laboon-local'},`accounts-admin-${randomUUID()}`),db=getFirestore(app),auth=getAuth(app);
async function call(name,user,data={}){return(await fetch(`http://127.0.0.1:5001/demo-laboon-local/europe-west1/${name}`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${user.idToken}`},body:JSON.stringify({data:{...data,sessionSecret:user.secret}})})).json();}
async function user(){const response=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=local-test',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:`admin-accounts-${randomUUID()}@example.test`,password:`Fixture-${randomUUID()}`,returnSecureToken:true})});const u=await response.json();assert.ok(u.idToken);u.secret=randomBytes(32).toString('hex');assert.ok((await call('startAccountSession',u,{secret:u.secret,operationId:randomUUID()})).result);return u;}
describe('account administration callable integration',()=>{
 let root,player;const id='admin-accounts-local-fixture';
 beforeEach(async()=>{root=await user();player=await user();await db.doc(`adminRoles/${root.localId}`).set({role:'super-admin',active:true,revision:1});await db.doc(`games/${id}`).set({name:'اختبار محلي',enabled:true,sessionMode:'direct',maxMatchMinutes:30});});
 const edit=(patch={})=>({targetUid:player.localId,expectedRevision:0,operationId:randomUUID(),reason:'اختبار إدارة محلي',...patch});
 const grant=(patch={})=>({targetUid:player.localId,gameId:id,expectedRevision:0,operationId:randomUUID(),reason:'تعويض اختباري',action:'grant',durationDays:30,attempts:3,...patch});
 test('player cannot enumerate accounts; view permission does not grant edit or subscription rights',async()=>{
   assert.equal((await call('listAdminAccounts',player)).error.status,'PERMISSION_DENIED');const viewer=await user();await db.doc(`adminRoles/${viewer.localId}`).set({role:'admin',active:true,permissions:['accounts.view'],gameIds:[],revision:1});
   const detail=(await call('getAdminAccount',viewer,{targetUid:player.localId})).result;assert.equal(detail.canEdit,false);assert.equal(detail.canManageSubscriptions,false);assert.deepEqual(detail.role.permissions,[]);assert.equal('passwordHash' in detail,false);assert.equal('sessionSecret' in detail,false);
   assert.equal((await call('updateAdminAccount',viewer,edit({displayName:'محظور'}))).error.status,'PERMISSION_DENIED');assert.equal((await call('adjustAccountSubscription',viewer,grant())).error.status,'PERMISSION_DENIED');
 });
 test('Arabic normalized prefix, email, UID, provider, status and sort queries return safe metadata',async()=>{
   assert.ok((await call('updateAdminAccount',root,edit({displayName:'زُهُور اختبار'}))).result);
   for(const query of [{field:'name',search:'زهور'},{field:'email',search:player.email.toUpperCase()},{field:'uid',search:player.localId},{field:'uid',search:player.localId,provider:'password',status:'active'}]){const response=await call('listAdminAccounts',root,query);assert.ok(response.result,JSON.stringify(response));assert.ok(response.result.items.some(item=>item.uid===player.localId));}
   assert.equal((await call('listAdminAccounts',root,{field:'uid',search:player.localId,provider:'google.com'})).result.items.length,0);
   for(const sort of ['newest','oldest','name','email'])assert.ok((await call('listAdminAccounts',root,{provider:'password',status:'active',sort})).result);
   assert.equal((await call('listAdminAccounts',root,{cursor:'missing-user'})).error.status,'INVALID_ARGUMENT');
 });
 test('profile edits are revision checked, idempotent and retained after provider refresh or a new session',async()=>{
   const input=edit({displayName:'اسم المنصة'});const first=await call('updateAdminAccount',root,input);assert.equal(first.result.revision,1);assert.deepEqual(await call('updateAdminAccount',root,input),first);
   assert.equal((await call('updateAdminAccount',root,{...input,displayName:'مختلف'})).error.status,'ALREADY_EXISTS');assert.equal((await call('updateAdminAccount',root,edit({displayName:'قديم'}))).error.status,'FAILED_PRECONDITION');
   await auth.updateUser(player.localId,{displayName:'اسم Google جديد'});assert.equal((await call('getAccount',player)).result.displayName,'اسم المنصة');player.secret=randomBytes(32).toString('hex');assert.ok((await call('startAccountSession',player,{secret:player.secret,operationId:randomUUID()})).result);assert.equal((await call('getAccount',player)).result.displayName,'اسم المنصة');
   const history=(await call('listAccountRecords',root,{targetUid:player.localId,kind:'activity'})).result;assert.equal(history.items.filter(item=>item.kind==='account.profile.updated').length,1);
 });
 test('simultaneous edits do not overwrite each other',async()=>{const responses=await Promise.all([call('updateAdminAccount',root,edit({displayName:'أ'})),call('updateAdminAccount',root,edit({displayName:'ب'}))]);assert.equal(responses.filter(r=>r.result).length,1);assert.equal(responses.filter(r=>r.error?.status==='FAILED_PRECONDITION').length,1);});
 test('platform suspension invalidates the active secret immediately; enabling needs a fresh session',async()=>{
   assert.ok((await call('updateAdminAccount',root,edit({disabled:true}))).result);assert.ok((await call('getAccount',player)).error);assert.ok((await call('startAccountSession',player,{secret:player.secret,operationId:randomUUID()})).error);
   assert.equal((await db.doc(`sessionSignals/${player.localId}`).get()).data().reason,'account-disabled');assert.equal((await auth.getUser(player.localId)).disabled,false);
   assert.ok((await call('updateAdminAccount',root,edit({disabled:false,expectedRevision:1}))).result);assert.ok((await call('getAccount',player)).error);player.secret=randomBytes(32).toString('hex');assert.ok((await call('startAccountSession',player,{secret:player.secret,operationId:randomUUID()})).result);assert.ok((await call('getAccount',player)).result);
 });
 test('self, super administrator, protected staff, credentials and provider blocks cannot be bypassed',async()=>{
   assert.equal((await call('updateAdminAccount',root,edit({targetUid:root.localId,displayName:'أنا'}))).error.status,'FAILED_PRECONDITION');
   const admin=await user();await db.doc(`adminRoles/${admin.localId}`).set({role:'admin',active:true,permissions:['accounts.view','accounts.edit','subscriptions.manage'],gameIds:[],revision:1});
   assert.equal((await call('updateAdminAccount',admin,edit({targetUid:root.localId,disabled:true}))).error.status,'FAILED_PRECONDITION');assert.equal((await call('adjustAccountSubscription',admin,grant({targetUid:root.localId}))).error.status,'PERMISSION_DENIED');
   assert.equal((await call('updateAdminAccount',root,edit({displayName:'أ',role:'super-admin'}))).error.status,'INVALID_ARGUMENT');await auth.updateUser(player.localId,{disabled:true});assert.equal((await call('updateAdminAccount',root,edit({disabled:false}))).error.status,'FAILED_PRECONDITION');
 });
 test('grant retries create one ledger event, extension adds credits, and cancellation cannot restore old grants',async()=>{
   const input=grant();const first=await call('adjustAccountSubscription',root,input);assert.equal(first.result.remainingAttempts,3);assert.deepEqual(await call('adjustAccountSubscription',root,input),first);
   assert.equal((await call('adjustAccountSubscription',root,grant())).error.status,'FAILED_PRECONDITION');const second=await call('adjustAccountSubscription',root,grant({expectedRevision:1}));assert.equal(second.result.remainingAttempts,6);assert.ok(second.result.endsAt>=first.result.endsAt+30*86400000);
   const cancel=await call('adjustAccountSubscription',root,grant({action:'cancel',expectedRevision:2,durationDays:null,attempts:null}));assert.equal(cancel.result.status,'cancelled');assert.equal(cancel.result.remainingAttempts,0);
   const fresh=await call('adjustAccountSubscription',root,grant({expectedRevision:3,durationDays:null,attempts:2}));assert.equal(fresh.result.remainingAttempts,2);assert.equal(fresh.result.endsAt,null);
   const records=(await call('listAccountRecords',player,{kind:'subscriptions'})).result.items;assert.equal(records.find(s=>s.gameId===id).revision,4);
 });
 test('history is scoped and paginated; sale codes and other player data are never exposed',async()=>{
   for(let i=0;i<22;i++)await db.doc(`accountActivity/${player.localId}/entries/fixture-${i}`).set({kind:'fixture',actorUid:root.localId,createdAt:Date.now()+i,reason:'سبب مسجل',secretHash:'private'});
   const page=(await call('listAccountRecords',player,{kind:'activity'})).result;assert.equal(page.items.length,20);assert.ok(page.nextCursor);assert.ok(page.items.every(i=>i.actor==='الإدارة'&&!('secretHash' in i)));assert.ok((await call('listAccountRecords',player,{kind:'activity',cursor:page.nextCursor})).result.items.length>=3);
   assert.equal((await call('listAccountRecords',player,{targetUid:root.localId,kind:'activity'})).error.status,'PERMISSION_DENIED');
   await db.doc(`codeRedemptions/admin-history-${randomUUID()}`).set({uid:player.localId,batchId:'fixture-batch',createdAt:Date.now(),code:'DO-NOT-EXPOSE'});const redemptions=(await call('listAccountRecords',player,{kind:'redemptions'})).result;assert.ok(redemptions.items.some(i=>i.batchId==='fixture-batch'));assert.ok(redemptions.items.every(i=>!('code' in i)));
 });
 test('disabled and retired game grants fail and revoked administrative roles fail even on an idempotent retry',async()=>{
   await db.doc(`games/${id}`).update({registryManaged:true});assert.equal((await call('adjustAccountSubscription',root,grant())).error.status,'FAILED_PRECONDITION');await db.doc(`games/${id}`).update({registryManaged:false});
   await db.doc(`users/${player.localId}`).update({disabled:true});assert.equal((await call('adjustAccountSubscription',root,grant())).error.status,'FAILED_PRECONDITION');await db.doc(`users/${player.localId}`).update({disabled:false});
   const input=edit({displayName:'قبل سحب الصلاحية'});assert.ok((await call('updateAdminAccount',root,input)).result);await db.doc(`adminRoles/${root.localId}`).update({active:false});assert.equal((await call('updateAdminAccount',root,input)).error.status,'PERMISSION_DENIED');
 });
});
