import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {writeFileSync,mkdirSync} from 'node:fs';
Object.assign(process.env,{GCLOUD_PROJECT:'demo-laboon-local',FIRESTORE_EMULATOR_HOST:'127.0.0.1:8080',FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9099'});
const {initializeApp}=await import('firebase-admin/app');const {getFirestore}=await import('firebase-admin/firestore');
const db=getFirestore(initializeApp({projectId:'demo-laboon-local'},`taghia-${randomUUID()}`));
const {subscriptionRef}=await import('../../functions/lib/subscription-service.js');
const hex=()=>randomBytes(32).toString('hex');
async function raw(name,account,data={}){return(await fetch(`http://127.0.0.1:5001/demo-laboon-local/europe-west1/${name}`,{method:'POST',headers:{'Content-Type':'application/json',...(account?{Authorization:`Bearer ${account.idToken}`}:{})},body:JSON.stringify({data:{...data,...(account?.secret?{sessionSecret:account.secret}:{})}})})).json();}
async function call(name,account,data={}){const response=await raw(name,account,data);assert.ok(response.result,`${name}: ${JSON.stringify(response)}`);return response.result;}
async function user(){const a=await(await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=local-test',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:`taghia-${randomUUID()}@example.test`,password:`Fixture-${randomUUID()}`,returnSecureToken:true})})).json();assert.ok(a.idToken);a.secret=hex();await call('startAccountSession',a,{secret:a.secret,operationId:randomUUID()});return a;}
const cred=()=>({device:hex(),tab:randomUUID(),sequence:0});

test('new identifier supports code issuance, redemption, joining, complete games and reconnect in shared/phones modes without touching unrelated data',async()=>{
 const root=await user();await db.doc(`adminRoles/${root.localId}`).set({role:'super-admin',active:true,permissions:[],gameIds:[],revision:1});
 const unrelated=db.doc(`games/unrelated-${randomUUID()}`);await unrelated.set({name:'لعبة أخرى',enabled:true,testOnly:true});
 const otherCode=db.doc(`activationCodes/${hex()}`);await otherCode.set({gameIds:[unrelated.id],status:'unused',attempts:7});
 const otherSub=subscriptionRef(root.localId,unrelated.id);await otherSub.set({gameId:unrelated.id,gameName:'لعبة أخرى',status:'active',grants:[{remaining:7}]});
 const snapshots=await db.getAll(unrelated,otherCode,otherSub);
 const games=await call('listAdminGames',root);assert.equal(games.items.filter(g=>g.id==='al-taghia').length,1);assert.ok(!games.items.some(g=>g.id==='secret-hitler'));
 const game=games.items.find(g=>g.id==='al-taghia');assert.equal(game.name,'الطاغية');
 await call('updateAdminGame',root,{gameId:'al-taghia',expectedRevision:game.revision,operationId:randomUUID(),presentation:{name:'الطاغية',description:'اختبار محلي',instructions:'',audience:'5–10',imageUrl:null,coverImageUrl:null,purchaseUrl:null,order:0,visible:true,enabled:true}});
 assert.deepEqual((await call('listCodeGames',root)).items.map(g=>g.id).sort(),games.items.map(g=>g.id).sort());
 assert.ok((await raw('createCodeBatch',root,{name:'رفض القديم',gameIds:['secret-hitler'],durationDays:30,attempts:1,count:1,activationExpiresAt:null,operationId:randomUUID()})).error);
 const {batchId}=await call('createCodeBatch',root,{name:'الطاغية اختبار',gameIds:['al-taghia'],durationDays:30,attempts:3,count:2,activationExpiresAt:null,operationId:randomUUID()});
 const values=(await call('readCodeBatchValues',root,{batchId})).items;const fixtures=[];
 for(const [index,mode] of ['shared','phones'].entries()){
  const host=await user(),proof=await call('previewActivationCode',host,{code:values[index].value});assert.equal(proof.games[0].gameName,'الطاغية');
  await call('redeemActivationCode',host,{code:values[index].value,previewId:proof.previewId,operationId:randomUUID()});
  const subscriptions=await call('listMySubscriptions',host);assert.equal(subscriptions.items[0].gameId,'al-taghia');assert.equal(subscriptions.items[0].gameName,'الطاغية');
  assert.equal((await call('getPlayableGame',host,{gameId:'al-taghia'})).name,'الطاغية');
  const hc=cred(),room=await call('alTaghiaCreateRoom',host,{...hc,name:'المضيف',playing:false,mode,operationId:randomUUID()});const code=room.code;hc.code=code;
  const people=[];
  for(let i=0;i<5;i++){
   const credentials={...cred(),code};const identity=await call('alTaghiaIssueGuestIdentity',null,{code,device:credentials.device});
   const guest=await(await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=local-test',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:identity.token,returnSecureToken:true})})).json();assert.ok(guest.idToken);
   guest.localId=identity.uid;
   const joined=await call('alTaghiaEnterRoom',guest,{...credentials,name:`لاعب ${i+1}`,guest:true});people.push({account:guest,credentials,seat:joined.seat});
  }
  const read=async()=> (await call('alTaghiaReadRoom',host,hc)).board;
  let terminalCompletionError=null;
  async function act(person,decision){
   const before=await read(),id=randomUUID(),sequence=person.credentials.sequence+1;
   const response=await raw('alTaghiaAct',person.account,{...person.credentials,decision,epoch:before.epoch,version:before.version,id,sequence});
   assert.ok(response.result, JSON.stringify(response));
   // Retrying the exact committed operation must succeed without repeating it.
   const repeated=await raw('alTaghiaAct',person.account,{...person.credentials,decision,epoch:before.epoch,version:before.version,id,sequence});
   assert.deepEqual(repeated.result,response.result);
   person.credentials.sequence=sequence;return read();
  }
  const owner={account:host,credentials:hc};await act(owner,{kind:'deal'});
  const pass=await call('alTaghiaPreviewPass',host,hc);assert.equal((await call('alTaghiaReadPreview',host,{code,key:pass.key})).board.revealed.length,0);
  for(const person of people){person.personal=await call('alTaghiaReadPersonal',person.account,person.credentials);assert.ok(person.personal.role);await act(person,{kind:'ready'});}
  await act(owner,{kind:'start'});let board=await read(),steps=0;
  const player=id=>people.find(p=>p.seat===id);
  while(board.phase!=='finished'&&steps++<250){
   if(['discussion','results'].includes(board.phase))board=await act(owner,{kind:'advance'});
   else if(board.phase==='nomination'){const target=board.eligible.find(id=>player(id).personal.role!=='hitler')||board.eligible[0];board=await act(player(board.president),{kind:'nominate',target});}
   else if(board.phase==='vote'){for(const seat of board.seats.filter(p=>p.alive))board=await act(player(seat.id),{kind:'vote',yes:true});}
   else if(['president','chancellor'].includes(board.phase)){
    const person=player(board.phase==='president'?board.president:board.chancellor);const personal=await call('alTaghiaReadPersonal',person.account,person.credentials);
    const discard=Math.max(0,personal.hand.indexOf('fascist'));board=await act(person,{kind:'discard',index:discard});
   }else if(board.phase==='power'){const target=board.targets.find(id=>player(id).personal.role==='hitler')||board.targets[0];board=await act(player(board.president),{kind:'target',target});}
   else if(board.phase==='inspect')board=await act(player(board.president),{kind:'seen'});
   else assert.fail(`Unexpected phase ${board.phase}`);
  }
  assert.equal(board.phase,'finished');assert.ok(board.winner);assert.equal(board.revealed.length,5);assert.ok(board.laws.length>0);
  const preview=(await call('alTaghiaReadPreview',host,{code,key:pass.key})).board;assert.equal(preview.revealed.length,5);
  const reconnect=await call('alTaghiaEnterRoom',people[0].account,people[0].credentials);assert.equal(reconnect.seat,people[0].seat);assert.equal(reconnect.board.winner,board.winner);
  assert.equal((await subscriptionRef(host.localId,'al-taghia').get()).data().grants[0].remaining,2);
  fixtures.push({mode,code,winner:board.winner,board,terminalCompletionError,previewUrl:`http://127.0.0.1:5173/al-taghia/index.html?room=${code}&preview=1#view=${pass.key}`});
  // The original host can complete its platform session through its existing API.
  const state=(await db.doc(`alTaghiaRooms/${code}/alTaghiaServer/state`).get()).data();
  assert.equal((await db.doc(`gameSessions/${state.platformSessionId}`).get()).data().status,'completed');
  assert.equal((await db.doc(`activeSessionLocks/${(await import('../../functions/lib/subscription-service.js')).digest(`${host.localId}:al-taghia`)}`).get()).exists,false);
  // The public owner-only endpoint still rejects a guest.
  assert.ok((await raw('finishGameSession',people[0].account,{sessionId:state.platformSessionId,action:'complete'})).error);
  // Preserve the finished local fixture for responsive browser QA. Replay/reset
  // transitions are covered separately by the unchanged engine test suite.
 }
 assert.deepEqual((await db.getAll(unrelated,otherCode,otherSub)).map(s=>s.data()),snapshots.map(s=>s.data()));
 mkdirSync('.local',{recursive:true});writeFileSync('.local/al-taghia-qa.json',JSON.stringify(fixtures,null,2));
});
