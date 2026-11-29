import { test, before, after } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, deleteDoc, collection, getDocs } from 'firebase/firestore';
let env;
before(async () => { env = await initializeTestEnvironment({ projectId:'demo-laboon-local', firestore:{host:'127.0.0.1',port:8080,rules:readFileSync('firestore.rules','utf8')} }); });
after(async () => { await env?.cleanup(); });
for (const identity of ['anonymous','player','admin-claim']) {
  test(`Firestore denies protected reads/writes for ${identity}`, async () => {
    const client = identity === 'anonymous' ? env.unauthenticatedContext() : env.authenticatedContext(identity,{role:identity === 'admin-claim' ? 'super-admin' : 'player'});
    for (const name of ['users','games','gameAdminOperations','subscriptions','activationCodes','activationPreviews','activationOperations','codeRedemptions','subscriptionEvents','gameSessions','gameSessionSecrets','roomInvites','gameSessionMemberships','activeSessionLocks','rateLimits','adminRoles','adminRoleOperations','platformState','gameSettings','auditLogs','secretHitlerRooms','secretHitlerHostRooms','secretHitlerGuestIdentities']) {
      const target=doc(client.firestore(),name,'protected');
      await assertFails(getDoc(target));
      await assertFails(setDoc(target,{role:'super-admin'}));
      await assertFails(deleteDoc(target));
    }
    const nested=doc(client.firestore(),'subscriptions','another-owner','games','protected-game');
    await assertFails(getDoc(nested));
    await assertFails(setDoc(nested,{grants:[{remaining:null,expiresAt:null}]}));
    await assertFails(getDoc(doc(client.firestore(),'gameSessions','protected','participants','member')));
    await assertFails(setDoc(doc(client.firestore(),'gameSessionMemberships','owner','sessions','forged'),{joinedAt:0}));
  });
}
test('Secret Hitler members can read only the public board and presence; private state and writes stay denied',async()=>{
  const code='ABCDEF';
  await env.withSecurityRulesDisabled(async context=>{
    const db=context.firestore();
    await setDoc(doc(db,'secretHitlerRooms',code),{phase:'lobby',readUntil:Date.now()+60_000});
    await setDoc(doc(db,'secretHitlerRooms',code,'access','room-member'),{mode:'player'});
    await setDoc(doc(db,'secretHitlerRooms',code,'presence','seat-1'),{until:Date.now()+60_000});
    await setDoc(doc(db,'secretHitlerRooms',code,'secretHitlerServer','state'),{roles:{secret:'hidden'}});
  });
  const member=env.authenticatedContext('room-member').firestore();
  const outsider=env.authenticatedContext('room-outsider').firestore();
  const board=doc(member,'secretHitlerRooms',code);
  await assertSucceeds(getDoc(board));
  await assertSucceeds(getDocs(collection(board,'presence')));
  await assertFails(getDoc(doc(outsider,'secretHitlerRooms',code)));
  await assertFails(getDoc(doc(member,'secretHitlerRooms',code,'secretHitlerServer','state')));
  await assertFails(setDoc(doc(member,'secretHitlerRooms',code),{phase:'finished'}));
  await assertFails(setDoc(doc(member,'secretHitlerRooms',code,'presence','seat-2'),{until:Date.now()+60_000}));
});
test('session signal exposes only owner status; private session documents stay inaccessible',async()=>{
  await env.withSecurityRulesDisabled(async context=>{
    await setDoc(doc(context.firestore(),'sessionSignals','signal-owner'),{version:'fixture-version',revoked:false});
    await setDoc(doc(context.firestore(),'accountSessions','signal-owner'),{secretHash:'fixture-hash'});
  });
  const owner=env.authenticatedContext('signal-owner').firestore();
  const other=env.authenticatedContext('another-user').firestore();
  await assertSucceeds(getDoc(doc(owner,'sessionSignals','signal-owner')));
  await assertFails(getDoc(doc(other,'sessionSignals','signal-owner')));
  await assertFails(getDocs(collection(owner,'sessionSignals')));
  await assertFails(setDoc(doc(owner,'sessionSignals','signal-owner'),{revoked:false,version:'forged'}));
  await assertFails(getDoc(doc(owner,'accountSessions','signal-owner')));
});

