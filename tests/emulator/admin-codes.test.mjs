import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
Object.assign(process.env,{GCLOUD_PROJECT:'demo-laboon-local',FIRESTORE_EMULATOR_HOST:'127.0.0.1:8080',FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9099'});
const {initializeApp}=await import('firebase-admin/app');const {getFirestore}=await import('firebase-admin/firestore');
const db=getFirestore(initializeApp({projectId:'demo-laboon-local'},`empty-games-${randomUUID()}`));
async function call(name,user,data={}){return (await fetch(`http://127.0.0.1:5001/demo-laboon-local/europe-west1/${name}`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${user.idToken}`},body:JSON.stringify({data:{...data,sessionSecret:user.secret}})})).json();}
async function user(){const value=await(await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=local-test',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:`empty-games-${randomUUID()}@example.test`,password:`Fixture-${randomUUID()}`,returnSecureToken:true})})).json();assert.ok(value.idToken);value.secret=randomBytes(32).toString('hex');assert.ok((await call('startAccountSession',value,{secret:value.secret,operationId:randomUUID()})).result);return value;}
test('the game registry is empty and code issuance rejects unregistered IDs without changing records',async()=>{
 const root=await user();await db.doc(`adminRoles/${root.localId}`).set({role:'super-admin',active:true,permissions:[],gameIds:[],revision:1});
 assert.deepEqual((await call('listAdminGames',root)).result.items,[]);
 assert.deepEqual((await call('listPublicGames',root)).result.items,[]);
 const before=(await db.collection('codeBatches').get()).size;
 for(const gameId of ['removed-game-a','removed-game-b']){
  const response=await call('createCodeBatch',root,{name:'must reject',gameIds:[gameId],durationDays:30,attempts:1,count:1,activationExpiresAt:null,operationId:randomUUID()});
  assert.ok(['FAILED_PRECONDITION','INVALID_ARGUMENT'].includes(response.error?.status),JSON.stringify(response));
 }
 assert.equal((await db.collection('codeBatches').get()).size,before);
});
