import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {resolve} from 'node:path';
import {mkdirSync,readFileSync} from 'node:fs';
Object.assign(process.env,{FIRESTORE_EMULATOR_HOST:'127.0.0.1:8080'});
const {initializeApp,deleteApp}=await import('firebase-admin/app');const {getFirestore}=await import('firebase-admin/firestore');
const {renameDevelopmentGame}=await import('../../scripts/rename-al-taghia-development.mjs');
test('development rename backs up and changes only this game, refuses production and mixed codes, and is idempotent',async()=>{
 const app=initializeApp({projectId:'demo-laboon-local'},`rename-${randomUUID()}`),db=getFirestore(app);
 const newRef=db.doc('games/al-taghia'),settingsRef=db.doc('gameSettings/al-taghia'),siteRef=db.doc('siteContent/main'),seoRef=db.doc('seoSettings/main');
 const saved=await db.getAll(newRef,settingsRef,siteRef,seoRef);
 const suffix=randomUUID(),other=db.doc(`games/other-${suffix}`),subscription=db.doc(`subscriptions/${suffix}/games/secret-hitler`),otherSubscription=db.doc(`subscriptions/${suffix}/games/other-${suffix}`),code=db.doc(`activationCodes/rename-${suffix}`);
 mkdirSync('.local',{recursive:true});const backup=resolve(`.local/rename-${suffix}.json`);
 try{
  await assert.rejects(()=>renameDevelopmentGame(db,{project:'laboon-prod-dmm-2026',apply:true,backup}),/Only/);
  const batch=db.batch();batch.delete(newRef);batch.delete(settingsRef);batch.set(db.doc('games/secret-hitler'),{name:'هتلر السري',description:'هتلر والفاشيون والليبراليون',visible:true,enabled:true,imageUrl:'https://example.test/unchanged.png',order:3});batch.set(db.doc('gameSettings/secret-hitler'),{values:{sessionMode:'direct'}});batch.set(siteRef,{content:{featuredGameIds:['secret-hitler',other.id],heroTitle:'اسم ثابت'}});batch.set(seoRef,{settings:{games:{'secret-hitler':{title:'هتلر السري',slug:'/games/secret-hitler'},[other.id]:{title:'آخر'}}}});batch.set(subscription,{gameId:'secret-hitler'});batch.set(otherSubscription,{gameId:other.id,grants:[{remaining:7}]});batch.set(other,{name:'آخر'});batch.set(code,{gameIds:['secret-hitler',other.id],status:'unused',revision:1});await batch.commit();
  await assert.rejects(()=>renameDevelopmentGame(db,{project:'demo-laboon-local',apply:true,backup}),/Mixed/);
  assert.equal((await db.doc('games/secret-hitler').get()).exists,true);assert.equal((await newRef.get()).exists,false);
  await code.update({gameIds:['secret-hitler']});const unrelated=(await db.getAll(other,otherSubscription)).map(s=>s.data());
  const plan=await renameDevelopmentGame(db,{project:'demo-laboon-local'});assert.ok(plan.changes.some(c=>c.path===subscription.path));
  await renameDevelopmentGame(db,{project:'demo-laboon-local',apply:true,backup});
  assert.equal(JSON.parse(readFileSync(backup)).project,'demo-laboon-local');
  assert.equal((await newRef.get()).get('name'),'الطاغية');assert.equal((await newRef.get()).get('imageUrl'),'https://example.test/unchanged.png');assert.equal((await newRef.get()).get('order'),3);
  assert.equal((await subscription.get()).exists,false);assert.equal((await db.doc('games/secret-hitler').get()).exists,false);assert.equal((await code.get()).get('status'),'disabled');
  assert.deepEqual((await db.getAll(other,otherSubscription)).map(s=>s.data()),unrelated);
  assert.deepEqual((await siteRef.get()).get('content.featuredGameIds'),['al-taghia',other.id]);
  assert.equal((await seoRef.get()).get('settings.games.al-taghia.slug'),'/games/al-taghia');
  assert.equal((await renameDevelopmentGame(db,{project:'demo-laboon-local'})).alreadyRenamed,true);
 }finally{
  const batch=db.batch();for(const snap of saved)if(snap.exists)batch.set(snap.ref,snap.data());else batch.delete(snap.ref);await batch.commit();await db.terminate();await deleteApp(app);
 }
});
