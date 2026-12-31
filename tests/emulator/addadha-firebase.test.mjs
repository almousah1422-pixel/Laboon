import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import {test} from 'node:test';
import {gzipSync,gunzipSync} from 'node:zlib';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {addGrant} from '../../functions/lib/entitlement-policy.js';

const projectId='demo-laboon-local';
process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080';
process.env.GCLOUD_PROJECT=projectId;
const origin='http://127.0.0.1:5001';
const fixtures=new Map();
const answers=['ألف','باء','جيم'].map((text,index)=>({text,points:30-index*10,aliases:[],hint:''}));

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
  const state=db.doc('addadhaBeta/state');
  const game=db.doc('games/addadha');
  const previous=await db.getAll(state,game);
  const category={id:randomUUID(),name:'فئة اختبار سحابية',type:'official',kind:'normal',status:'visible'};
  try{
    const [admin,host,unsubscribed]=await Promise.all([account(),account(),account()]);
    const role=db.doc('adminRoles/'+admin.localId);
    await role.set({role:'admin',active:true,permissions:['games.manage'],gameIds:['addadha'],revision:1});
    await callable(admin,'listAdminGames');
    await game.update({enabled:true});
    const subscription=db.doc('subscriptions/'+host.localId+'/games/addadha');
    await subscription.set(addGrant(undefined,'addadha','cloud-fixture','grant',30,2,Date.now()));
    const initial={db:{categories:[category],questions:Array.from({length:12},(_,index)=>({
      id:randomUUID(),categoryId:category.id,text:'سؤال اختبار اصطناعي '+index,difficulty:'متوسط',status:'visible',answers,
    })),cards:[],requests:[],history:{},rooms:{}},previews:[],limits:[],joinLimits:[]};
    await state.set({compressed:gzipSync(JSON.stringify(initial))});
    const home=await fetch(origin+'/__addadha/');
    const homeHtml=await home.text();
    assert.match(homeHtml,/data-runtime="firebase"/);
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
    assert.equal((await route(room+'?key='+key)).data.privateQuestion,undefined);
    assert.equal((await subscription.get()).data().grants[0].remaining,2);
    const start={type:'start',id:randomUUID(),revision:team.revision};
    const starts=await Promise.all([route(room+'/action',{identity:host,body:start}),route(room+'/action',{identity:host,body:start})]);
    assert.equal(starts[0].data.revision,starts[1].data.revision);
    assert.equal((await subscription.get()).data().grants[0].remaining,1);
    await route(room+'/action',{identity:host,body:{type:'reveal',id:randomUUID(),revision:starts[0].data.revision,answer:0}});
    const publicTeam=(await route(room+'?key='+key)).data;
    assert.ok(publicTeam.question.answers[0].discovered);
    assert.ok(publicTeam.question.answers.slice(1).every(answer=>answer.hidden));
    assert.equal(publicTeam.privateQuestion,undefined);
    await route(room+'/close',{identity:host,body:{confirm:true}});

    const solo=(await route('/individual',{identity:host,body:{categories},status:201})).data;
    const individual='/individual/'+solo.id;
    const invite=new URL((await route(individual+'/share',{identity:host})).data.url);
    assert.match(await (await fetch(invite)).text(),/data-runtime="firebase"/);
    const join=invite.searchParams.get('join');
    await route(individual+'/join?join=bad',{body:{name:'ضيف'},status:400});
    await route(individual+'/join',{identity:host,body:{name:'المضيف'}});
    const guest=await route(individual+'/join?join='+join,{body:{name:'ضيف اصطناعي'}});
    assert.match(guest.headers.get('Set-Cookie'),/^__session=.*HttpOnly.*Secure/);
    const current=(await route(individual,{identity:host})).data;
    await route(individual+'/start',{cookie:guest.cookie,body:{id:randomUUID(),revision:current.revision},status:400});
    const active=(await route(individual+'/start',{identity:host,body:{id:randomUUID(),revision:current.revision}})).data;
    assert.equal((await subscription.get()).data().grants[0].remaining,0);
    assert.equal((await route('/me',{identity:host})).data.user.owner,host.localId);
    assert.ok((await route(individual,{cookie:guest.cookie})).data.question.answers.every(answer=>answer.hidden));
    const answer=(await route(individual+'/answer',{cookie:guest.cookie,body:{id:randomUUID(),answer:'ألف',
      questionKey:`${active.round}:${active.index}:${active.tieRound}`}})).data;
    assert.equal(answer.feedback.kind,'correct');
    const persisted=JSON.parse(gunzipSync((await state.get()).get('compressed')).toString());
    assert.equal(persisted.db.rooms[solo.id].phase,'running');
    const latest=(await route(individual,{identity:host})).data;
    await route(individual+'/close',{identity:host,body:{id:randomUUID(),revision:latest.revision,confirm:true}});
    assert.equal((await route('/me',{identity:host})).data.user,null);
  }finally{
    for(const document of previous){
      if(document.exists)await document.ref.set(document.data());
      else await document.ref.delete();
    }
    await deleteApp(app);
  }
});
