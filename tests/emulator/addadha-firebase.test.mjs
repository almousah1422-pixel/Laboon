import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import {test} from 'node:test';
import {gzipSync,gunzipSync} from 'node:zlib';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {initializeApp as initializeClient,deleteApp as deleteClient} from 'firebase/app';
import {collection,connectFirestoreEmulator,doc,getDocFromServer,getDocsFromServer,getFirestore as clientFirestore,onSnapshot,terminate} from 'firebase/firestore';
import {addGrant} from '../../functions/lib/entitlement-policy.js';

const projectId='demo-laboon-local';
process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080';
process.env.GCLOUD_PROJECT=projectId;
const origin='http://127.0.0.1:5001';
const fixtures=new Map();
const answers=['ألف','باء','جيم'].map((text,index)=>({text,points:30-index*10,aliases:[],hint:''}));

function watchRevision(db,key,{display=false}={}){
  const revisions=[];
  const waiters=new Set();
  let failure;
  const stop=onSnapshot(doc(db,'addadhaRoomSignals',key),{includeMetadataChanges:true},snapshot=>{
    if(snapshot.metadata.fromCache)return;
    const value=snapshot.data();
    if(value){
      assert.deepEqual(Object.keys(value).sort(),display?['board','readUntil','revision']:['readUntil','revision']);
      if(display){
        const board=JSON.parse(value.board);
        assert.equal(board.revision,value.revision);
        for(const property of ['privateQuestion','privateHint','ledger','viewKey','owner','signal'])assert.equal(board[property],undefined);
        assert.ok(board.question.answers.every(answer=>!answer.hidden||Object.keys(answer).length===1));
      }
    }
    revisions.push(value?.revision??null);
    for(const wake of waiters)wake();
  },error=>{failure=error;for(const wake of waiters)wake();});
  return {revisions,stop,wait(target){
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{waiters.delete(check);reject(Error('Missing live revision '+target));},8000);
      function check(){
        if(!failure&&!revisions.includes(target))return;
        clearTimeout(timer);
        waiters.delete(check);
        if(failure)reject(failure);else resolve();
      }
      waiters.add(check);check();
    });
  }};
}

async function observeRoom(db,initial,read,display=false){
  globalThis.document={documentElement:{dataset:{runtime:'firebase'}}};
  const {gameObserver}=await import('../../packages/games/addadha/public/transport.js?test=firestore');
  delete globalThis.document;
  const states=[];
  const observer=gameObserver('/events',read,initial,{display,subscribe(key,next,fail){
    return onSnapshot(doc(db,'addadhaRoomSignals',key),{includeMetadataChanges:true},snapshot=>{
      const data=snapshot.data();
      next({revision:data?.revision,board:data?.board,fromCache:snapshot.metadata.fromCache});
    },fail);
  }});
  let notify;
  observer.onmessage=event=>{states.push(JSON.parse(event.data));notify?.();};
  return {stop:()=>observer.close(),wait(predicate){
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{notify=undefined;reject(Error('Room observer did not receive the expected state'));},12_000);
      notify=()=>{
        const match=states.find(predicate);
        if(match){clearTimeout(timer);notify=undefined;resolve(match);}
      };
      notify();
    });
  }};
}

async function account(){
  const response=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=local-fixture',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({email:`addadha-cloud-${randomUUID()}@example.test`,password:'Fixture-'+randomUUID(),returnSecureToken:true}),
  });
  const identity=await response.json();
  assert.ok(identity.idToken,JSON.stringify(identity));
  identity.secret=randomBytes(32).toString('hex');
  fixtures.set(identity.localId,{Authorization:'Bearer '+identity.idToken,'X-Laboon-Session':identity.secret});
  await callable(identity,'startAccountSession',{secret:identity.secret,operationId:randomUUID()});
  return identity;
}
async function callable(identity,name,data={}){
  const response=await fetch(`${origin}/${projectId}/europe-west1/${name}`,{
    method:'POST',headers:{...fixtures.get(identity.localId),'Content-Type':'application/json'},
    body:JSON.stringify({data:{...data,sessionSecret:identity.secret}}),
  });
  const body=await response.json();
  assert.equal(response.status,200,JSON.stringify(body));
  return body.result;
}
async function route(path,{identity,body,cookie,admin=false,status=200}={}){
  const response=await fetch(origin+'/__addadha'+(admin?'/admin':'')+'/api'+path,{
    method:body===undefined?'GET':'POST',
    headers:{Origin:origin,'Content-Type':'application/json',...fixtures.get(identity?.localId),...(cookie?{Cookie:cookie}:{})},
    body:body===undefined?undefined:JSON.stringify(body),
    signal:AbortSignal.timeout(10_000),
  });
  assert.equal(response.status,status,`${path} ${response.status===status?'':await response.text()}`);
  return {data:await response.json(),cookie:response.headers.get('Set-Cookie')?.split(';')[0],headers:response.headers};
}

test('Firebase HTTP beta persists state, isolates game roles, and debits attempts atomically',{timeout:60000},async()=>{
  const app=initializeApp({projectId},'addadha-beta-'+randomUUID());
  const db=getFirestore(app);
  const client=initializeClient({projectId,apiKey:'local-fixture'},'addadha-watch-'+randomUUID());
  const viewer=clientFirestore(client);
  connectFirestoreEmulator(viewer,'127.0.0.1',8080);
  const watches=[];
  const state=db.doc('addadhaBeta/state');
  const game=db.doc('games/addadha');
  const previous=await db.getAll(state,game);
  const category={id:randomUUID(),name:'فئة اختبار سحابية',type:'official',kind:'normal',status:'visible'};
  try{
    const [admin,host,soloHost,unsubscribed,legacyHost]=await Promise.all([account(),account(),account(),account(),account()]);
    const role=db.doc('adminRoles/'+admin.localId);
    await role.set({role:'admin',active:true,permissions:['games.manage'],gameIds:['addadha'],revision:1});
    await callable(admin,'listAdminGames');
    await game.set({enabled:true},{merge:true});
    const subscription=db.doc('subscriptions/'+host.localId+'/games/addadha');
    const soloSubscription=db.doc('subscriptions/'+soloHost.localId+'/games/addadha');
    await subscription.set(addGrant(undefined,'addadha','cloud-fixture','grant',30,2,Date.now()));
    await soloSubscription.set(addGrant(undefined,'addadha','cloud-fixture','grant',30,1,Date.now()));
    await db.doc('subscriptions/'+legacyHost.localId+'/games/addadha').set(addGrant(undefined,'addadha','cloud-fixture','grant',30,1,Date.now()));
    const initial={db:{categories:[category],questions:Array.from({length:12},(_,index)=>({
      id:randomUUID(),categoryId:category.id,text:'سؤال اختبار اصطناعي '+index,difficulty:'متوسط',status:'visible',answers,
    })),cards:[],requests:[],history:{},rooms:{}},previews:[],limits:[],joinLimits:[]};
    const legacyId=randomUUID();
    initial.db.rooms[legacyId]={id:legacyId,owner:legacyHost.localId,mode:'individual',revision:4,phase:'lobby',updatedAt:Date.now(),deadline:null,
      players:[],queue:[],processed:[],categoryIds:[category.id],categoryNames:[category.name],joinKey:'fixture-invite'};
    await state.set({compressed:gzipSync(JSON.stringify(initial))});
    const home=await fetch(origin+'/__addadha/');
    const homeHtml=await home.text();
    assert.match(homeHtml,/data-runtime="firebase"/);
    assert.match(home.headers.get('Content-Security-Policy'),/connect-src 'self' http:\/\/127\.0\.0\.1:8080/);
    const liveBundle=await fetch(origin+'/__addadha/live-sdk.js');
    assert.equal(liveBundle.status,200);
    assert.match(liveBundle.headers.get('Content-Type'),/javascript/);
    assert.match(await liveBundle.text(),/watchRoomSignal/);
    const entry=new URL(homeHtml.match(/src="([^"]+\/app\.js)"/)[1],home.url);
    const client=await (await fetch(entry)).text();
    const categoriesImport=client.match(/import\(['"]([^'"]*content-manager\.js)['"]\)/)?.[1];
    assert.ok(categoriesImport,'The player must be able to load My Categories from the game entry');
    const categoriesModule=new URL(categoriesImport,entry);
    assert.equal(categoriesModule.pathname,'/__addadha/content-manager.js');
    const script=await fetch(categoriesModule);
    assert.equal(script.status,200);
    assert.match(script.headers.get('Content-Type'),/javascript/);
    assert.match(await script.text(),/export function createContentManager/);
    assert.match(home.headers.get('X-Robots-Tag'),/noindex/);
    assert.equal((await fetch(origin+'/__addadha/content/bank.json')).status,404);
    assert.equal((await fetch(origin+'/__addadha/admin/api/%72ooms')).status,404);
    assert.equal((await route('/me',{identity:unsubscribed})).data.user,null);
    assert.equal((await route('/me',{identity:host,admin:true})).data.user,null);
    assert.equal((await route('/me',{identity:admin,admin:true})).data.user.role,'admin');
    assert.equal((await route('/catalog',{identity:host})).data.questions.length,0);
    assert.equal((await route('/catalog',{identity:admin,admin:true})).data.questions.length,12);
    assert.equal((await route('/rooms',{identity:legacyHost})).data.room,legacyId);
    const migrated=(await route('/individual/'+legacyId,{identity:legacyHost})).data;
    assert.equal(migrated.revision,4);
    assert.match(migrated.signal,/^[a-f0-9]{64}$/);
    await route('/individual/'+legacyId+'/close',{identity:legacyHost,body:{id:randomUUID(),revision:4,confirm:true}});
    const categories=[category.id];
    const teams=[{name:'الأول',color:'#942e40'},{name:'الثاني',color:'#347263'}];
    const team=(await route('/rooms',{identity:host,body:{categories,teams},status:201})).data;
    const room='/rooms/'+team.id;
    const share=(await route(room+'/share',{identity:host})).data;
    const display=new URL(share.url);
    assert.match(await (await fetch(display)).text(),/data-runtime="firebase"/);
    const key=display.searchParams.get('key');
    assert.match(share.qr,/^data:image\/png/);
    const privateRoom=await route(room,{identity:host});
    assert.ok(privateRoom.data.privateQuestion);
    const displayRoom=(await route(room+'?key='+key)).data;
    assert.equal(displayRoom.privateQuestion,undefined);
    assert.equal(displayRoom.signal,privateRoom.data.signal);
    const screenWatch=watchRevision(viewer,displayRoom.signal,{display:true});
    watches.push(screenWatch);
    const screenClient=await observeRoom(viewer,displayRoom,async()=>(await route(room+'?key='+key)).data,true);
    watches.push(screenClient);
    await screenWatch.wait(team.revision);
    await assert.rejects(getDocFromServer(doc(viewer,'addadhaRooms',team.id)),{code:'permission-denied'});
    await assert.rejects(getDocsFromServer(collection(viewer,'addadhaRoomSignals')),{code:'permission-denied'});
    assert.equal((await subscription.get()).data().grants[0].remaining,2);
    const start={type:'start',id:randomUUID(),revision:team.revision};
    const starts=await Promise.all([route(room+'/action',{identity:host,body:start}),route(room+'/action',{identity:host,body:start})]);
    assert.equal(starts[0].data.revision,starts[1].data.revision);
    assert.equal((await subscription.get()).data().grants[0].remaining,1);
    const solo=(await route('/individual',{identity:soloHost,body:{categories,duration:5},status:201})).data;
    const individual='/individual/'+solo.id;
    const invite=new URL((await route(individual+'/share',{identity:soloHost})).data.url);
    assert.match(await (await fetch(invite)).text(),/data-runtime="firebase"/);
    const join=invite.searchParams.get('join');
    await route(individual+'/join?join=bad',{body:{name:'ضيف'},status:400});
    await route(individual+'/join',{identity:soloHost,body:{name:'المضيف'}});
    const guest=await route(individual+'/join?join='+join,{body:{name:'ضيف اصطناعي'}});
    assert.match(guest.headers.get('Set-Cookie'),/^__session=.*HttpOnly.*Secure/);
    const removedGuest=await route(individual+'/join?join='+join,{body:{name:'ضيف للإزالة'}});
    const oldSignal=watchRevision(viewer,removedGuest.data.signal);
    watches.push(oldSignal);
    await oldSignal.wait(removedGuest.data.revision);
    await route(individual+'/remove',{identity:soloHost,body:{id:randomUUID(),revision:removedGuest.data.revision,player:removedGuest.data.self}});
    await oldSignal.wait(null);
    await route(individual,{cookie:removedGuest.cookie,status:400});
    const guestView=(await route(individual,{cookie:guest.cookie})).data;
    assert.notEqual(guestView.signal,guest.data.signal);
    const current=(await route(individual,{identity:soloHost})).data;
    await route(individual+'/start',{cookie:guest.cookie,body:{id:randomUUID(),revision:current.revision},status:400});
    const guestWatch=watchRevision(viewer,guestView.signal);
    watches.push(guestWatch);
    const guestClient=await observeRoom(viewer,guestView,async()=>(await route(individual,{cookie:guest.cookie})).data);
    watches.push(guestClient);
    await guestWatch.wait(current.revision);
    const bankBefore=await state.get();
    const [activeResponse,revealResponse]=await Promise.all([
      route(individual+'/start',{identity:soloHost,body:{id:randomUUID(),revision:current.revision}}),
      route(room+'/action',{identity:host,body:{type:'reveal',id:randomUUID(),revision:starts[0].data.revision,answer:0}}),
    ]);
    const active=activeResponse.data;
    await Promise.all([screenWatch.wait(revealResponse.data.revision),guestWatch.wait(active.revision)]);
    assert.equal((await soloSubscription.get()).data().grants[0].remaining,0);
    assert.equal((await route('/me',{identity:soloHost})).data.user.owner,soloHost.localId);
    const publicTeam=await screenClient.wait(data=>data.revision===revealResponse.data.revision);
    assert.ok(publicTeam.question.answers[0].discovered);
    assert.ok(publicTeam.question.answers.slice(1).every(answer=>answer.hidden));
    assert.equal(publicTeam.privateQuestion,undefined);
    assert.ok((await route(individual,{cookie:guest.cookie})).data.question.answers.every(answer=>answer.hidden));
    const answer=(await route(individual+'/answer',{cookie:guest.cookie,body:{id:randomUUID(),answer:'ألف',
      questionKey:`${active.round}:${active.index}:${active.tieRound}`}})).data;
    assert.equal(answer.feedback.kind,'correct');
    await guestWatch.wait(answer.revision);
    assert.equal(screenWatch.revisions.at(-1),revealResponse.data.revision);
    const separateRoom=db.doc('addadhaRooms/'+solo.id);
    assert.equal(JSON.parse(gunzipSync((await separateRoom.get()).get('compressed'))).room.phase,'running');
    const persisted=JSON.parse(gunzipSync((await state.get()).get('compressed')).toString());
    assert.deepEqual(persisted.db.rooms,{});
    assert.equal(bankBefore.updateTime.isEqual((await state.get()).updateTime),true);
    const timedOut=await guestClient.wait(data=>data.phase==='questionEnd');
    assert.equal(timedOut.endReason,'timeout');
    await guestWatch.wait(timedOut.revision);
    const move={type:'pause',id:randomUUID(),revision:publicTeam.revision};
    await route(room+'/action?key='+key,{body:move,status:400});
    const hostAccount=db.doc('accountSessions/'+host.localId);
    await hostAccount.update({revoked:true});
    try{
      await route(room+'/action',{identity:host,body:move,status:400});
    }finally{await hostAccount.update({revoked:false});}
    const teamRoom=(await db.doc('addadhaRooms/'+team.id).get()).get('compressed');
    const platformMatch=JSON.parse(gunzipSync(teamRoom)).room.platformMatch;
    const match=db.doc('gameSessions/'+platformMatch.sessionId);
    await match.update({status:'closed'});
    try{
      await route(room+'/action',{identity:host,body:move,status:400});
    }finally{await match.update({status:'active'});}
    assert.equal((await route(room+'?key='+key)).data.revision,publicTeam.revision);
    await Promise.all([
      route(individual+'/close',{identity:soloHost,body:{id:randomUUID(),revision:timedOut.revision,confirm:true}}),
      route(room+'/close',{identity:host,body:{confirm:true}}),
    ]);
    await Promise.all([guestWatch.wait(null),screenWatch.wait(null)]);
    assert.equal((await route('/me',{identity:soloHost})).data.user,null);
  }finally{
    for(const watch of watches)watch.stop();
    await terminate(viewer);
    await deleteClient(client);
    for(const document of previous){
      if(document.exists)await document.ref.set(document.data());
      else await document.ref.delete();
    }
    await deleteApp(app);
  }
});
