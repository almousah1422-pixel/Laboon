import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
Object.assign(process.env,{GCLOUD_PROJECT:'demo-laboon-local',FIRESTORE_EMULATOR_HOST:'127.0.0.1:8080',FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9099'});
const {initializeApp}=await import('firebase-admin/app');const {getFirestore}=await import('firebase-admin/firestore');
const db=getFirestore(initializeApp({projectId:'demo-laboon-local'},`admin-only-${randomUUID()}`));
async function call(name,user,data={}){return (await fetch(`http://127.0.0.1:5001/demo-laboon-local/europe-west1/${name}`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${user.idToken}`},body:JSON.stringify({data:{...data,sessionSecret:user.secret}})})).json();}
test('main administrator keeps administration but player service endpoints reject direct calls',async()=>{
 const user=await(await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=local-test',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:`admin-only-${randomUUID()}@example.test`,password:`Password-${randomUUID()}`,returnSecureToken:true})})).json();assert.ok(user.idToken);
 user.secret=randomBytes(32).toString('hex');assert.ok((await call('startAccountSession',user,{secret:user.secret,operationId:randomUUID()})).result);
 const role=db.doc(`adminRoles/${user.localId}`);await role.set({role:'super-admin',active:true,permissions:[],gameIds:[],revision:1});
 assert.equal((await call('getMyAccess',user)).result.role,'super-admin');assert.ok((await call('getAdminSiteContent',user)).result);assert.ok((await call('listAdminGames',user)).result);
 const sessionId='a'.repeat(64);
 for(const [name,data] of [
  ['startGameRoom',{sessionId}],['finishGameSession',{sessionId,action:'complete'}],['getGameSession',{sessionId}],['listMyGameSessions',{}],['listMySubscriptions',{}],['previewActivationCode',{code:'LB0123456789ABCDEF0123456789ABCDEF'}],['redeemActivationCode',{code:'LB0123456789ABCDEF0123456789ABCDEF',previewId:randomUUID(),operationId:randomUUID()}]
 ]){const response=await call(name,user,data);assert.equal(response.error?.status,'PERMISSION_DENIED',`${name}: ${JSON.stringify(response)}`);}
 assert.equal((await db.collection('gameSessions').where('uid','==',user.localId).get()).size,0);
 await role.update({active:false});assert.ok((await call('listMySubscriptions',user)).result,'Player access resumes only after the role is removed');
});

