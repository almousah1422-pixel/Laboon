import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {mkdtemp, readFile, realpath, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename, dirname, join} from 'node:path';
import {test} from 'node:test';
import {createServer} from 'vite';
import {deleteApp,initializeApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {addadhaLocalPlugin} from '../../packages/games/addadha/src/vite-local.mjs';
import {workbook} from '../../packages/games/addadha/src/excel.mjs';
import {addGrant} from '../../functions/lib/entitlement-policy.js';

const config = {projectId:'demo-laboon-local', emulators:true, functionsRegion:'europe-west1'};
const callables = `http://127.0.0.1:5001/${config.projectId}/${config.functionsRegion}`;
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
process.env.GCLOUD_PROJECT = config.projectId;

async function call(name, identity, data) {
  const response = await fetch(callables + '/' + name, {
    method:'POST',
    headers:{Authorization:'Bearer '+identity.idToken,'Content-Type':'application/json'},
    body:JSON.stringify({data:{...data,sessionSecret:identity.secret}}),
  });
  const body=await response.json();
  assert.ok(response.ok,JSON.stringify(body));
  return body.result;
}

async function newAccount() {
  const response=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=addadha-test',{
    method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({email:`addadha-${randomUUID()}@example.test`,password:'Fixture-'+randomUUID(),returnSecureToken:true}),
  });
  const user=await response.json();
  assert.ok(user.idToken,JSON.stringify(user));
  user.secret=randomBytes(32).toString('hex');
  await call('startAccountSession',user,{secret:user.secret,operationId:randomUUID()});
  return user;
}

function readSse(response) {
  assert.match(response.headers.get('content-type')??'',/text\/event-stream/);
  const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer='';
  return {
    async next() {
      for (;;) {
        const newline=buffer.indexOf('\n');
        if(newline!==-1){
          const line=buffer.slice(0,newline);
          buffer=buffer.slice(newline+1);
          if(line.startsWith('data: '))return JSON.parse(line.slice(6));
          continue;
        }
        const chunk=await reader.read();
        assert.equal(chunk.done,false,'stream closed before state update');
        buffer+=chunk.value;
      }
    },
    close:()=>reader.cancel(),
  };
}

test('Addadha checks Laboon accounts and synchronizes team display and individual guests', {timeout:60000}, async ()=>{
  const directory=await mkdtemp(join(tmpdir(),'laboon-addadha-'));
  const baseline=JSON.parse(await readFile(new URL('../../packages/games/addadha/content/bank.json',import.meta.url),'utf8'));
  await writeFile(join(directory,'state.json'),JSON.stringify({...baseline,categories:[],questions:[],history:{},requests:[]}));
  const app=initializeApp({projectId:config.projectId},'addadha-'+randomUUID());
  const db=getFirestore(app);
  const catalogue=db.doc('games/addadha');
  const previous=await catalogue.get();
  const vite=await createServer({root:directory,configFile:false,plugins:[addadhaLocalPlugin(config,{directory})],
    server:{host:'127.0.0.1',port:0,ws:false}});
  const streams=[];
  try {
    await vite.listen();
    const origin='http://127.0.0.1:'+vite.httpServer.address().port;
    const base=origin+'/__addadha';
    async function exchange(account, scope='', patch={}) {
      return fetch(base+scope+'/session',{method:'POST',headers:{
        Origin:origin,Authorization:'Bearer '+account.idToken,'X-Laboon-Session':account.secret,...patch,
      }});
    }
    async function request(path,{cookie,body,admin=false,raw=false}={}) {
      const response=await fetch(base+(admin?'/admin':'')+'/api'+path,{
        method:body===undefined?'GET':'POST',
        headers:{Origin:origin,...(cookie?{Cookie:cookie}:{}),...(body!==undefined?{'Content-Type':raw?'application/octet-stream':'application/json'}:{})},
        body:body===undefined?undefined:raw?body:JSON.stringify(body),signal:AbortSignal.timeout(8000),
      });
      return response;
    }
    async function api(path,{status=200,...options}={}) {
      const response=await request(path,options);
      const data=await response.json();
      assert.equal(response.status,status,`${path} ${JSON.stringify(data)}`);
      return {data,cookie:response.headers.get('set-cookie')?.split(';')[0]};
    }
    const [admin,host,stranger]=await Promise.all([newAccount(),newAccount(),newAccount()]);
    const role=db.doc('adminRoles/'+admin.localId);
    await role.set({role:'admin',active:true,permissions:['games.manage'],gameIds:['addadha'],revision:1});
    const {items}=await call('listAdminGames',admin,{});
    assert.ok(items.some(game=>game.id==='addadha'&&!game.enabled));
    const subscription=db.doc('subscriptions/'+host.localId+'/games/addadha');
    await subscription.set(addGrant(undefined,'addadha','addadha-test','grant',30,2,Date.now()));
    const attempts=async()=>(await subscription.get()).data().grants[0].remaining;
    assert.equal((await exchange(host)).status,403);
    await catalogue.update({enabled:true});
    assert.equal((await exchange(stranger)).status,403);
    assert.equal((await exchange(host,'/admin')).status,403);
    assert.equal((await exchange(host,'',{Origin:'https://example.test'})).status,403);
    assert.equal((await exchange(host,'',{'X-Laboon-Session':stranger.secret})).status,403);
    const hostGrant=await exchange(host);
    const adminGrant=await exchange(admin,'/admin');
    assert.equal(hostGrant.status,200);
    assert.equal(adminGrant.status,200);
    assert.match(hostGrant.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);
    const ownerCookie=hostGrant.headers.get('set-cookie').split(';')[0];
    const adminCookie=adminGrant.headers.get('set-cookie').split(';')[0];
    assert.equal((await fetch(base+'/admin',{headers:{Cookie:ownerCookie}})).status,403);
    assert.match(await (await fetch(base+'/admin',{headers:{Cookie:adminCookie}})).text(),/إدارة محتوى عدّدها/);
    assert.equal((await api('/me',{cookie:ownerCookie})).data.user.owner,host.localId);
    assert.equal((await api('/me',{cookie:adminCookie,admin:true})).data.user.role,'admin');
    assert.equal(await attempts(),2);
    await api('/rooms',{admin:true,cookie:adminCookie,body:{},status:403});

    const answers=['ألف','باء','جيم'].map((text,index)=>({text,points:30-index*10}));
    const category=(await api('/category',{admin:true,cookie:adminCookie,body:{name:'فئة اختبار اصطناعية'}})).data;
    for(let i=0;i<12;i++)await api('/question',{admin:true,cookie:adminCookie,
      body:{categoryId:category.id,text:'سؤال اصطناعي '+i,answers}});
    const playerCatalog=(await api('/catalog',{cookie:ownerCookie})).data;
    assert.equal(playerCatalog.questions.length,0);
    assert.ok(playerCatalog.playableCategories.some(item=>item.id===category.id));
    const categories=[category.id];
    const manage=(path,body,options={})=>api(path,{admin:true,cookie:adminCookie,body,...options});
    const classification=(await manage('/classification',{name:'تصنيف اصطناعي',status:'visible'})).data;
    await manage('/classification/move',{categoryIds:categories,classificationId:classification.id});
    assert.equal((await manage('/catalog')).data.categories.find(item=>item.id===category.id).classificationId,classification.id);
    await manage('/classification/delete',{id:classification.id,confirm:true},{status:400});
    const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aEwAAAABJRU5ErkJggg==','base64');
    const {image}=(await manage('/assets',png,{raw:true})).data;
    const imageResponse=await fetch(base+image);
    assert.equal(imageResponse.status,200);
    assert.deepEqual(Buffer.from(await imageResponse.arrayBuffer()),png);
    const template=await request('/excel/template',{admin:true,cookie:adminCookie});
    assert.equal(template.status,200);
    assert.match(template.headers.get('content-disposition'),/addadha-template\.xlsx/);
    const xlsx=await workbook([category],[{id:randomUUID(),categoryId:category.id,text:'سؤال استيراد اصطناعي',
      difficulty:'متوسط',status:'visible',answers}]);
    const preview=(await manage('/excel/preview',xlsx,{raw:true})).data;
    assert.equal(preview.valid.length,1);
    assert.equal((await manage('/excel/import',{id:preview.id})).data.added,1);
    const imported=(await manage('/catalog')).data.questions.find(item=>item.text==='سؤال استيراد اصطناعي');
    await manage('/question',{...imported,status:'hidden'});
    assert.equal((await manage('/catalog')).data.questions.find(item=>item.id===imported.id).status,'hidden');
    await manage('/question/delete',{id:imported.id,confirm:true});
    const card=(await manage('/card',{name:'بطاقة اصطناعية',effect:'double',value:2,enabled:true})).data;
    await manage('/card',{...card,enabled:false});
    assert.equal((await manage('/catalog')).data.cards.find(item=>item.id===card.id).enabled,false);
    await manage('/card/delete',{id:card.id,confirm:true});
    const playerEdit=(path,body)=>api(path,{cookie:ownerCookie,body});
    const personal=(await playerEdit('/category',{name:'فئة مجتمع اصطناعية'})).data;
    for(let index=0;index<3;index++)await playerEdit('/question',{categoryId:personal.id,text:'سؤال مجتمع اصطناعي '+index,answers});
    const requestId=(await playerEdit('/publish',{id:personal.id})).data.id;
    await manage('/review',{id:requestId,approve:false,reason:'سبب اختبار اصطناعي'});
    const approvedId=(await playerEdit('/publish',{id:personal.id})).data.id;
    await manage('/review',{id:approvedId,approve:true});
    const community='community-'+personal.id;
    assert.ok((await manage('/catalog')).data.categories.some(item=>item.id===community));
    await manage('/community/hide',{id:community,hidden:true});
    assert.equal((await manage('/catalog')).data.categories.find(item=>item.id===community).status,'hidden');

    let team=(await api('/rooms',{cookie:ownerCookie,status:201,body:{categories,
      teams:[{name:'الأول',color:'#942e40'},{name:'الثاني',color:'#347263'}]}})).data;
    const match='/rooms/'+team.id;
    assert.ok(team.privateQuestion);
    assert.equal(await attempts(),2);
    const share=(await api(match+'/share',{cookie:ownerCookie})).data;
    const display=new URL(share.url);
    assert.equal(display.pathname,'/__addadha/display');
    assert.match(share.qr,/^data:image\/png/);
    assert.match(await (await fetch(display)).text(),/\/__addadha\/app\.js/);
    assert.equal((await fetch(base+'/assets/Arabic.ttf')).status,200);
    assert.equal((await fetch(base+'/identity/fonts/Tajawal-Regular.ttf')).status,200);
    await api(match+'?key=forged',{status:400});
    const screen=readSse(await fetch(base+'/api'+match+'/events'+display.search.replace(/room=[^&]+&/,'')));
    streams.push(screen);
    const before=await screen.next();
    assert.equal(before.privateQuestion,undefined);
    assert.ok(before.question.answers.every(answer=>answer.hidden));
    await api(match+'/action'+display.search,{body:{type:'start'},status:400});
    const act=async(type,extra={})=>{
      team=(await api(match+'/action',{cookie:ownerCookie,
        body:{id:randomUUID(),revision:team.revision,type,...extra}})).data;
    };
    await act('start');
    assert.equal(await attempts(),1);
    assert.equal((await screen.next()).phase,'running');
    await act('reveal',{answer:0});
    assert.equal(await attempts(),1);
    const revealed=await screen.next();
    assert.ok(revealed.question.answers[0].text);
    assert.ok(revealed.question.answers.slice(1).every(answer=>answer.hidden));
    await api(match+'/close',{cookie:ownerCookie,body:{confirm:true}});

    const individual=(await api('/individual',{cookie:ownerCookie,body:{categories},status:201})).data;
    const room='/individual/'+individual.id;
    const invitation=(await api(room+'/share',{cookie:ownerCookie})).data;
    const invite=new URL(invitation.url);
    const joinKey=invite.searchParams.get('join');
    assert.equal(invite.pathname,'/__addadha/individual');
    assert.match(await (await fetch(invite)).text(),/\/__addadha\/individual\.js/);
    await api(room+'/invite?join=forged',{status:400});
    await api(room+'/join',{body:{name:'ضيف دون دعوة'},status:400});
    await api(room+'/join',{cookie:ownerCookie,body:{name:'المضيف'}});
    const guest=await api(room+'/join?join='+joinKey,{body:{name:'ضيف الاختبار'}});
    assert.ok(guest.cookie);
    assert.equal(guest.data.isHost,false);
    assert.equal(await attempts(),1);
    const guestFeed=readSse(await fetch(base+'/api'+room+'/events?join='+joinKey,{headers:{Cookie:guest.cookie}}));
    streams.push(guestFeed);
    assert.equal((await guestFeed.next()).phase,'lobby');
    const lobby=(await api(room,{cookie:ownerCookie})).data;
    await api(room+'/start',{cookie:guest.cookie,body:{id:randomUUID(),revision:lobby.revision},status:400});
    const running=(await api(room+'/start',{cookie:ownerCookie,body:{id:randomUUID(),revision:lobby.revision}})).data;
    assert.equal(await attempts(),0);
    assert.equal((await exchange(host)).status,200,'host can reload during the last paid match');
    const round=await guestFeed.next();
    assert.equal(round.phase,'running');
    assert.equal(round.settings,undefined);
    assert.ok(round.question.answers.every(answer=>answer.hidden));
    const answered=(await api(room+'/answer?join='+joinKey,{cookie:guest.cookie,
      body:{id:randomUUID(),questionKey:`${running.round}:${running.index}:${running.tieRound}`,answer:'ألف'}})).data;
    assert.equal(answered.feedback.kind,'correct');
    assert.ok((await guestFeed.next()).question.answers[0].discovered);
    assert.equal((await api(room,{cookie:guest.cookie})).data.self,guest.data.self);
    const current=(await api(room,{cookie:ownerCookie})).data;
    await api(room+'/close',{cookie:ownerCookie,body:{id:randomUUID(),revision:current.revision,confirm:true}});
    assert.equal((await exchange(host)).status,403,'no new match after the last attempt');

    await role.update({active:false});
    assert.equal((await fetch(base+'/admin',{headers:{Cookie:adminCookie}})).status,403);
    await subscription.delete();
    await api('/rooms',{cookie:ownerCookie,status:400});
  } finally {
    await Promise.allSettled(streams.map(stream=>stream.close()));
    await vite.close();
    if(previous.exists)await catalogue.set(previous.data());
    else await catalogue.delete();
    await deleteApp(app);
    const cleanup=await realpath(directory);
    assert.equal(dirname(cleanup),await realpath(tmpdir()));
    assert.ok(basename(cleanup).startsWith('laboon-addadha-'));
    await rm(cleanup,{recursive:true});
  }
});
