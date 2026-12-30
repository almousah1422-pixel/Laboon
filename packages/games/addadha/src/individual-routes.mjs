import {randomUUID} from 'node:crypto';
import QRCode from 'qrcode';
import {createIndividual,joinIndividual,individualView,startIndividual,submitIndividual,nextIndividual,endIndividual,expireIndividual,resetIndividual,secret,hash} from './individual.mjs';
// Called by the server's single mutation queue. Persistence completes before any
// response/broadcast; outer rollback restores db on failed atomic persistence.
export function individualRoutes({db,store,send,body,gameBase,lifecycle,monitorHost,cloud,enqueue}){const streams=new Map(),limits=store.limits??new Map(),joinLimits=store.joinLimits??new Map();
 const cookieName=id=>'addadha_player_'+id.replaceAll('-','');
 function playerFor(req,m,guest=false){const cookies=(req.headers.cookie||'').split(';').map(s=>s.trim());const names=cloud?['__session']:guest?[cookieName(m.id)+'_guest',cookieName(m.id)]:[cookieName(m.id)];for(const name of names){const cookie=cookies.find(s=>s.startsWith(name+'='))?.slice(name.length+1);if(!cookie)continue;const p=m.players.find(p=>!p.left&&p.tokenHash===hash(cookie));if(p&&(!guest||p.id!==m.hostPlayerId))return p}return null}
 const online=(id,who)=>[...(streams.get(id)||[])].some(c=>c.who===who||c.host&&who==='host');
 function view(m,c){return individualView(m,{host:c.host,player:m.players.find(p=>p.id===c.who&&!p.left)||null,connected:p=>online(m.id,p)})}
 function publish(m){for(const c of streams.get(m.id)||[]){const player=m.players.find(p=>p.id===c.who);if(!c.host&&(!player||player.left)){c.res.write('event: removed\ndata: {}\n\n');c.res.end();continue}c.res.write(`data: ${JSON.stringify(view(m,c))}\n\n`)}}
 const touch=m=>{m.revision++;m.updatedAt=Date.now()};
 function rate(map,key,max,window){const now=Date.now(),old=map.get(key);if(!old||now-old.start>=window){map.set(key,{start:now,count:1});return}if(++old.count>max)throw Error('طلبات كثيرة؛ انتظر قليلًا ثم حاول مجددًا')}
 async function route(req,res,p,url,u,origin){if(p==='/api/individual'&&req.method==='POST'){if(!u)throw Error('صلاحية صاحب الاشتراك مطلوبة');if(Object.values(db.rooms).some(m=>m.owner===u.owner))throw Error('لديك غرفة نشطة؛ استأنفها أو أغلقها أولًا');const b=await body(req,false,4096),m=createIndividual(db,u.owner,b);m.operationId=randomUUID();db.rooms[m.id]=m;await store.save();send(res,201,individualView(m,{host:true}));return true}
 const match=p.match(/^\/api\/individual\/([\w-]+)(?:\/(\w+))?$/);if(!match)return false;const [,id,op]=match,m=Object.hasOwn(db.rooms,id)?db.rooms[id]:null;if(!m||m.mode!=='individual'){send(res,404,{error:'انتهت الغرفة أو أُغلقت'});return true}const owner=!!u&&u.owner===m.owner,guestMode=url.searchParams.has('join')||!owner,invite=typeof url.searchParams.get('join')==='string'&&hash(url.searchParams.get('join'))===hash(m.joinKey);if(url.searchParams.has('join')&&!invite)throw Error('رابط الانضمام غير صالح');const host=owner&&!guestMode,player=playerFor(req,m,guestMode);const c={host,who:player?.id||null};
 if(op==='invite'&&req.method==='GET'){if(!invite&&!host&&!player)throw Error('رابط الانضمام غير صالح');send(res,200,{id:m.id,phase:m.phase,count:m.players.filter(p=>!p.left).length,joined:!!player,host});return true}
 if(op==='join'&&req.method==='POST'){if(!invite&&!host)throw Error('رابط الانضمام غير صالح');if(player){send(res,200,view(m,c));return true}if(host&&m.hostPlayerId&&m.players.some(p=>p.id===m.hostPlayerId&&!p.left))throw Error('لديك مقعد مدير مشارك بالفعل؛ استعد جلسته من الجهاز نفسه');rate(joinLimits,req.socket.remoteAddress,80,60000);const b=await body(req,false,4096),key=secret();const added=joinIndividual(m,b.name,hash(key),{host});added.accountOwner=u?.owner||null;touch(m);await store.save();const name=cloud?'__session':cookieName(id)+(host?'':'_guest');const cookiePath=cloud?`${gameBase}/api/individual/${id}`:`${gameBase}/api`;res.setHeader('Set-Cookie',`${name}=${key}; HttpOnly; SameSite=Strict; Path=${cookiePath}${cloud||req.socket.encrypted?'; Secure':''}`);publish(m);send(res,200,view(m,{host,who:added.id}));return true}
 if(!host&&!player)throw Error('انضم إلى الغرفة عبر الرابط الخاص أولًا');
 if(op==='events'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive'});if(!streams.has(id))streams.set(id,new Set());c.res=res;streams.get(id).add(c);publish(m);if(host)monitorHost(req,res,'play',url,m.owner);res.on('close',()=>{streams.get(id)?.delete(c);enqueue(()=>{const room=db.rooms[id];if(room)publish(room)})});return true}
 if(!op&&req.method==='GET'){send(res,200,view(m,c));return true}
 if(op==='share'&&req.method==='GET'){if(!host)throw Error('صلاحية مدير الغرفة مطلوبة');const link=`${origin}${gameBase}/individual?room=${id}&join=${m.joinKey}`;send(res,200,{url:link,qr:await QRCode.toDataURL(link,{margin:2,width:320,color:{dark:'#192D43',light:'#E8DCC4'}})});return true}
 if(req.method!=='POST')throw Error('الطريقة غير مسموحة');const b=await body(req,false,4096);if(typeof b.id!=='string'||!/^[\w-]{8,100}$/.test(b.id))throw Error('معرف طلب صالح مطلوب');
 const qkey=`${m.round}:${m.index}:${m.tieRound}`,actor=op==='answer'?player?.id:host?'host':player?.id,key=`${actor}:${b.id}`;const prior=m.processed.find(x=>x.key===key);if(prior){send(res,200,{...view(m,c),feedback:prior.result});return true}
 let feedback=null;
 if(op==='answer'){if(!player)throw Error('يلزم مقعد لاعب');if(b.questionKey!==qkey)throw Error('تغير السؤال؛ انتظر المزامنة');rate(limits,id+':'+player.id,8,2000);if(m.processed.filter(x=>x.actor===player.id).length>=100)throw Error('وصلت إلى حد الإرسال لهذا السؤال');feedback=submitIndividual(m,player,b.answer);if(feedback.kind==='claimed'){send(res,200,{...view(m,c),feedback});return true}}
 else if(op==='leave'){if(!['lobby','finished'].includes(m.phase))throw Error('المغادرة متاحة بين المباريات؛ يمكنك قطع الاتصال ومتابعة اللعب لاحقًا');if(!player)throw Error('لا يوجد مقعد لاعب');player.left=true;player.hearts=0;if(m.hostPlayerId===player.id)m.hostPlayerId=null;if(m.phase==='running'&&m.players.filter(p=>p.participating&&!p.left&&(!m.tie||m.tieIds.includes(p.id))).every(p=>p.hearts===0))endIndividual(m,'hearts')}
 else {
  if(!host)throw Error('صلاحية مدير الغرفة مطلوبة');
  if(b.revision!==m.revision)throw Error('تغيرت الحالة؛ أعد المحاولة بعد المزامنة');
  if(m.platformMatch&&u.activeMatch!==m.platformMatch.sessionId&&op!=='close')throw Error('انتهت جلسة المباراة في لعبون.');
  switch(op){
   case 'start':
    startIndividual(m,db);
    m.platformMatch=await lifecycle.start(req,m.owner,m.operationId);
    m.processed=[];
    break;
   case 'next':nextIndividual(m,db);m.processed=[];break;
   case 'end':
    if(b.confirm!==true)throw Error('تأكيد إنهاء السؤال مطلوب');
    endIndividual(m);
    break;
   case 'reset':{
    const match=m.platformMatch;
    resetIndividual(m,db,b.settings);
    await lifecycle.finish(req,m.owner,match?.sessionId,'complete');
    delete m.platformMatch;
    m.operationId=randomUUID();
    break;
   }
   case 'remove':{
    if(!['lobby','finished'].includes(m.phase))throw Error('إزالة اللاعبين متاحة بين المباريات فقط');
    const target=m.players.find(p=>p.id===b.player);
    if(!target)throw Error('اللاعب غير موجود');
    target.left=true;
    if(m.hostPlayerId===target.id)m.hostPlayerId=null;
    break;
   }
   case 'close':{
    if(b.confirm!==true)throw Error('تأكيد إغلاق الغرفة مطلوب');
    await lifecycle.finish(req,m.owner,m.platformMatch?.sessionId,m.phase==='finished'?'complete':'close');
    delete db.rooms[id];
    for(const x of streams.get(id)||[]){x.res.write('event: closed\ndata: {}\n\n');x.res.end()}
    streams.delete(id);send(res,200,{closed:true});return true;
   }
   default:throw Error('إجراء غير متاح');
  }
 }
 m.processed.push({key,actor,result:feedback});touch(m);if(op==='start'||op==='next')await store.save();publish(m);send(res,200,{...view(m,c),feedback});return true}
 return {route,publish,expire:expireIndividual,playing(req,u){return Object.values(db.rooms).some(m=>m.mode==='individual'&&m.phase!=='finished'&&(playerFor(req,m,true)||playerFor(req,m)||u&&m.players.some(p=>!p.left&&p.accountOwner===u.owner)))},heartbeat(){for(const set of streams.values())for(const c of set)c.res.write(': heartbeat\n\n');for(const map of [limits,joinLimits])for(const [k,v]of map)if(Date.now()-v.start>60000)map.delete(k)},closeRoom(id){for(const c of streams.get(id)||[])c.res.end();streams.delete(id)},close(){for(const id of streams.keys())this.closeRoom(id)}};
}
