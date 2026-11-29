import {test,describe,before,beforeEach,after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
import express from 'express';
Object.assign(process.env,{GCLOUD_PROJECT:'demo-laboon-local',FIRESTORE_EMULATOR_HOST:'127.0.0.1:8080',FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9099'});
const require=createRequire(import.meta.url);
const {initializeApp}=await import('firebase-admin/app');const {getFirestore}=await import('firebase-admin/firestore');const {getAuth}=await import('firebase-admin/auth');
// Match the CommonJS SDK instance used by the deployed Functions modules;
// ESM has a separate HttpsError class and would mask expected business errors.
const {onCall,HttpsError}=require('firebase-functions/v2/https');
const admin=initializeApp({projectId:'demo-laboon-local'},`catalogue-${randomUUID()}`);const db=getFirestore(admin);
const {createGameCatalogueService}=await import('../../functions/lib/game-catalogue-service.js');
const {addGrant}=await import('../../functions/lib/entitlement-policy.js');const {subscriptionRef}=await import('../../functions/lib/subscription-service.js');
const a='catalogue-fixture-a',b='catalogue-fixture-b';
const defs=[a,b].map(id=>({id,defaultName:`اختبار محلي ${id}`,version:'1.0.0',type:'solo',playPath:`/play/${id}`,adminPath:`/admin/games/${id}/content`,capabilities:[],defaultSettings:{sessionMode:'direct',maxMatchMinutes:60,content:{untouched:'original'}}}));
const service=createGameCatalogueService(defs);let server,base,root;
async function call(name,account,data={},target=base){const response=await fetch(`${target}/${name}`,{method:'POST',headers:{'Content-Type':'application/json',...(account?{Authorization:`Bearer ${account.idToken}`}:{})},body:JSON.stringify({data:{...data,...(account?{sessionSecret:account.secret}:{})}})});return response.json();}
async function user(){const response=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=local-fixture',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:`catalogue-${randomUUID()}@example.test`,password:`Fixture-${randomUUID()}`,returnSecureToken:true})});const account=await response.json();assert.ok(account.idToken);account.secret=randomBytes(32).toString('hex');assert.ok((await call('startAccountSession',account,{secret:account.secret,operationId:randomUUID()},'http://127.0.0.1:5001/demo-laboon-local/europe-west1')).result);return account;}
async function role(account,permissions,gameIds=[]){await db.doc(`adminRoles/${account.localId}`).set({role:'admin',active:true,permissions,gameIds,revision:1});}
async function initialize(){const response=await call('listAdminGames',root);assert.ok(response.result,JSON.stringify(response));return response.result.items;}
const presentation=(patch={})=>({name:'لعبة اختبار محلي',description:'وصف اختبار لا يمثل منتجًا تجاريًا',instructions:'تعليمات الاختبار',audience:'مشاركان',imageUrl:'https://example.test/fixture.png',coverImageUrl:null,purchaseUrl:'https://example.test/store',order:0,visible:false,enabled:false,...patch});
async function update(account,patch={},options={}){return call('updateAdminGame',account,{gameId:a,expectedRevision:1,operationId:randomUUID(),presentation:presentation(patch),...options});}
describe('catalogue callable integration',()=>{
before(async()=>{
  const app=express();app.use(express.json());
  const identity=request=>{if(!request.auth||request.auth.token.firebase?.sign_in_provider==='anonymous')throw new HttpsError('unauthenticated','سجل الدخول أولًا.');return request.auth.uid;};
  for(const name of ['listAdminGames','getAdminGame','updateAdminGame','getPlayableGame'])app.all(`/${name}`,onCall({enforceAppCheck:false},request=>service[name](identity(request),request.data?.sessionSecret,request.data||{})));
  for(const name of ['listPublicGames','getPublicGame'])app.all(`/${name}`,onCall({enforceAppCheck:false},request=>service[name](request.data||{})));
  server=await new Promise(resolve=>{const instance=app.listen(0,'127.0.0.1',()=>resolve(instance));});base=`http://127.0.0.1:${server.address().port}`;
});
beforeEach(async()=>{
  // Explicit disposable demo fixture namespace, never a cloud migration.
  const batch=db.batch();for(const id of [a,b]){batch.delete(db.doc(`games/${id}`));batch.delete(db.doc(`gameSettings/${id}`));}await batch.commit();
  root=await user();await db.doc(`adminRoles/${root.localId}`).set({role:'super-admin',active:true,revision:1});
});
after(async()=>{if(server)await new Promise(resolve=>server.close(resolve));});
test('concurrent first reads initialize compiled definitions hidden and disabled exactly once',async()=>{
  const reads=await Promise.all([initialize(),initialize()]);assert.equal(reads[0].length,2);assert.ok(reads.flat().every(game=>!game.visible&&!game.enabled&&game.revision===1));
  const data=(await db.doc(`games/${a}`).get()).data();assert.equal(data.registryManaged,true);assert.equal(data.sessionMode,'direct');assert.equal((await db.doc(`gameSettings/${a}`).get()).data().values.content.untouched,'original');
  const audit=await db.collection('auditLogs').where('actorUid','==',root.localId).get();assert.equal(audit.docs.filter(doc=>doc.data().action==='game.initialized').length,2);
});
test('reinitialization and a new code version preserve edited presentation and game content',async()=>{
  await initialize();assert.ok((await update(root,{name:'اسم المالك',order:7})).result);await db.doc(`gameSettings/${a}`).update({'values.content.untouched':'owner content'});
  const next=createGameCatalogueService(defs.map(def=>({...def,version:'2.0.0',defaultName:'new default',defaultSettings:{sessionMode:'direct',maxMatchMinutes:90}})));
  const result=await next.listAdminGames(root.localId,root.secret);const current=result.items.find(game=>game.id===a);assert.equal(current.name,'اسم المالك');assert.equal(current.version,'2.0.0');assert.equal(current.revision,2);assert.equal((await db.doc(`gameSettings/${a}`).get()).data().values.content.untouched,'owner content');assert.equal((await db.doc(`games/${a}`).get()).data().maxMatchMinutes,60);
});
test('player, viewer, scoped manager and super admin have distinct server permissions',async()=>{
  await initialize();const player=await user();const viewer=await user();const manager=await user();await role(viewer,['games.view']);await role(manager,['games.manage'],[a]);
  assert.equal((await call('listAdminGames',player)).error.status,'PERMISSION_DENIED');
  const viewed=(await call('listAdminGames',viewer)).result.items;assert.equal(viewed.length,2);assert.ok(viewed.every(game=>!game.canEdit));assert.equal((await update(viewer)).error.status,'PERMISSION_DENIED');
  const scoped=(await call('listAdminGames',manager)).result.items;assert.deepEqual(scoped.map(game=>game.id),[a]);assert.ok((await update(manager)).result);assert.equal((await update(manager,{}, {gameId:b})).error.status,'PERMISSION_DENIED');
  assert.equal((await call('getAdminGame',manager,{gameId:b})).error.status,'PERMISSION_DENIED');
});
test('public reads expose only visible registered data and hide administrative fields',async()=>{
  await initialize();await db.doc('games/unregistered-fixture').set({...presentation({visible:true}),secret:'private'});
  assert.equal((await call('listPublicGames',null)).result.items.length,0);assert.equal((await call('getPublicGame',null,{gameId:a})).error.status,'NOT_FOUND');
  assert.ok((await update(root,{visible:true,enabled:false})).result);
  const visible=(await call('listPublicGames',null)).result.items;assert.equal(visible.length,1);assert.equal(visible[0].id,a);assert.equal(visible[0].enabled,false);assert.equal(visible[0].coverImageUrl,null);for(const key of ['revision','updatedBy','registryManaged','maxMatchMinutes','adminPath'])assert.equal(key in visible[0],false);
  assert.equal((await call('getPublicGame',null,{gameId:'unregistered-fixture'})).error.status,'NOT_FOUND');
});
test('all visibility and operation combinations preserve ownership and data',async()=>{
  await initialize();const player=await user();await subscriptionRef(player.localId,a).set(addGrant(undefined,a,'fixture','grant',30,3,Date.now()));
  let revision=1;for(const [visible,enabled] of [[false,false],[false,true],[true,false],[true,true]]){
    const response=await update(root,{visible,enabled},{expectedRevision:revision});assert.ok(response.result,JSON.stringify(response));revision++;
    assert.equal((await call('listPublicGames',null)).result.items.length,visible?1:0);
    const play=await call('getPlayableGame',player,{gameId:a});assert.equal(!!play.result,enabled);assert.equal((await subscriptionRef(player.localId,a).get()).data().grants[0].remaining,3);
  }
});
test('unregistered IDs, immutable identity and unsafe public fields are rejected while marketing fields stay optional',async()=>{
  await initialize();assert.equal((await update(root,{}, {gameId:'not-in-code'})).error.status,'NOT_FOUND');
  for(const patch of [{imageUrl:'javascript:alert(1)'},{purchaseUrl:'https://user:password@example.test'},{order:-1},{name:''},{sessionMode:'room'}]){
    const response=await update(root,patch);assert.ok(['INVALID_ARGUMENT','FAILED_PRECONDITION'].includes(response.error?.status),JSON.stringify(response));
  }
  assert.equal((await db.doc(`games/${a}`).get()).data().revision,1);
  const visible=await update(root,{name:'لعبة بلا تفاصيل',description:'',instructions:'',audience:'',imageUrl:null,visible:true,enabled:true});assert.ok(visible.result,JSON.stringify(visible));
  const publicGame=await call('getPublicGame',null,{gameId:a});assert.ok(publicGame.result,JSON.stringify(publicGame));assert.equal(publicGame.result.description,'');assert.equal(publicGame.result.instructions,'');assert.equal(publicGame.result.audience,'');assert.equal(publicGame.result.imageUrl,null);
});
test('idempotent save retries produce one revision and audit entry while conflicting IDs fail',async()=>{
  await initialize();const operationId=randomUUID();const first=await update(root,{name:'تعديل واحد'},{operationId});const second=await update(root,{name:'تعديل واحد'},{operationId});assert.deepEqual(second,first);assert.equal(first.result.revision,2);
  assert.equal((await update(root,{name:'تعديل آخر'},{operationId})).error.status,'ALREADY_EXISTS');
  const audit=await db.collection('auditLogs').where('actorUid','==',root.localId).get();assert.equal(audit.docs.filter(doc=>doc.data().action==='game.presentation.updated').length,1);
});
test('concurrent edits and stale revisions cannot overwrite a newer administrator change',async()=>{
  await initialize();const responses=await Promise.all([update(root,{name:'أ'}),update(root,{name:'ب'})]);assert.equal(responses.filter(r=>r.result).length,1);assert.equal(responses.filter(r=>r.error?.status==='FAILED_PRECONDITION').length,1);assert.equal((await update(root)).error.status,'FAILED_PRECONDITION');assert.equal((await db.doc(`games/${a}`).get()).data().revision,2);
});
test('canonical role revocation is effective immediately even for a previously authorized retry',async()=>{
  await initialize();const manager=await user();await role(manager,['games.manage'],[a]);const operationId=randomUUID();assert.ok((await update(manager,{}, {operationId})).result);await db.doc(`adminRoles/${manager.localId}`).update({active:false});assert.equal((await update(manager,{}, {operationId})).error.status,'PERMISSION_DENIED');
});
test('current secrets and active Firebase accounts are required for admin and playable access',async()=>{
  await initialize();const original=root.secret;const next=randomBytes(32).toString('hex');assert.ok((await call('startAccountSession',root,{secret:next,operationId:randomUUID()},'http://127.0.0.1:5001/demo-laboon-local/europe-west1')).result);
  assert.equal((await call('listAdminGames',root)).error.status,'UNAUTHENTICATED');assert.equal((await update(root)).error.status,'UNAUTHENTICATED');root.secret=next;assert.ok((await call('listAdminGames',root)).result);assert.notEqual(original,next);
  await getAuth(admin).updateUser(root.localId,{disabled:true});assert.ok((await call('getAdminGame',root,{gameId:a})).error);assert.ok((await call('getPlayableGame',root,{gameId:a})).error);
});
test('public cursor validation and retired managed runtime protect removed definitions',async()=>{
  await initialize();assert.equal((await call('listPublicGames',null,{cursor:'unlisted-game'})).error.status,'INVALID_ARGUMENT');
  const player=await user();await subscriptionRef(player.localId,a).set(addGrant(undefined,a,'fixture','grant',30,2,Date.now()));await db.doc(`games/${a}`).update({enabled:true});
  // Fixture factory definitions are deliberately absent from the deployed registry.
  const response=await call('createGameSession',player,{gameId:a,operationId:randomUUID()},'http://127.0.0.1:5001/demo-laboon-local/europe-west1');assert.equal(response.error.status,'FAILED_PRECONDITION');assert.equal((await subscriptionRef(player.localId,a).get()).data().grants[0].remaining,2);
  const defaultPublic=await call('listPublicGames',null,{},'http://127.0.0.1:5001/demo-laboon-local/europe-west1');assert.equal(defaultPublic.result.items.some(game=>game.id===a),false);
});
});
