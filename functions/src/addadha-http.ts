import {getAppCheck} from 'firebase-admin/app-check';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore,type Transaction} from 'firebase-admin/firestore';
import {getStorage} from 'firebase-admin/storage';
import {logger} from 'firebase-functions';
import {HttpsError} from 'firebase-functions/v2/https';
import type {Request} from 'firebase-functions/v2/https';
import type {Response} from 'express';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {catalogue} from './game-catalogue-service';
import {createGameSessionInTransaction,finishGameSessionInTransaction,getGameSession,requireActiveGameSessionInTransaction} from './game-session-service';
import {accountRecord} from './session-service';
import {deleteRoom,ensureRoomsSeparated,historyRef,joinLimitRef,ownerRef,pack,record,roomFrom,roomRef,transitionDue,unpack,writeRoom,type Limit,type PlatformMatch,type State} from './addadha-room-store';

const development='laboon-dev-dmm-2026';
const originDevelopment='https://'+development+'.web.app';
const origins=[originDevelopment,'https://'+development+'.firebaseapp.com'];
const base='/__addadha';
const directory=join(__dirname,'../addadha-runtime');
const maxInput=5*1024*1024;
type Scope='play'|'admin';
type Identity={uid:string;secret:string};
type Principal={role:'owner'|'admin';owner:string;activeMatch?:string};
type Store={
  db:State['db']; mode:string; save():Promise<void>;
  previews:Map<string,{expires:number}>; limits:Map<string,Limit>; joinLimits:Map<string,Limit>;
  readAsset(name:string):Promise<Buffer>; writeAsset(name:string,image:Buffer):Promise<void>;
};
type GameRequest={method:string;headers:Request['headers'];socket:{remoteAddress:string};[Symbol.asyncIterator]():AsyncGenerator<Buffer>};

class BufferedResponse{
  status=200;
  headersSent=false;
  headers:Record<string,string>={};
  body:string|Buffer='';
  setHeader(name:string,value:string){this.headers[name]=value;}
  writeHead(status:number,headers:Record<string,string>){this.status=status;Object.assign(this.headers,headers);this.headersSent=true;}
  end(body:string|Buffer=''){this.body=body;}
  includeSignal(roomId:string,signal:string){
    if(this.status>=400||typeof this.body!=='string'||!this.headers['Content-Type']?.startsWith('application/json'))return;
    const data=JSON.parse(this.body);
    if(data.id===roomId&&Number.isSafeInteger(data.revision))this.body=JSON.stringify({...data,signal});
  }
  send(res:Response){
    for(const [key,value] of Object.entries(this.headers))res.setHeader(key,value);
    res.status(this.status).send(this.body);
  }
}
class RejectedMutation extends Error{
  constructor(readonly response:BufferedResponse){super('Addadha mutation rejected');}
}
type RuntimeModule={createRuntime(options:{
  store:Store;
  cloud:true;
  resolvePrincipal(request:GameRequest,scope:Scope,path:string):Promise<Principal|null>;
  lifecycle:{
    start(req:GameRequest,owner:string,id:string):Promise<PlatformMatch>;
    finish(req:GameRequest,owner:string,id:string|undefined,action:'close'|'complete'):Promise<void>;
  };
}):{handle(req:GameRequest,res:BufferedResponse,url:URL,origin:string,scope:Scope):Promise<void>;advance():void;close():void;publicBoard(room:State['db']['rooms'][string]):unknown}};

let modulePromise:Promise<RuntimeModule>|undefined;
let initialPromise:Promise<State>|undefined;
function runtimeModule(){
  return modulePromise??=(import(pathToFileURL(join(directory,'src/server.mjs')).href) as Promise<RuntimeModule>)
    .catch(error=>{modulePromise=undefined;throw error;});
}
function initialState(){
  return initialPromise??=readFile(join(directory,'content/bank.json'),'utf8')
    .then(body=>({db:{...JSON.parse(body),history:{},requests:[],rooms:{}},previews:[],limits:[],joinLimits:[]}))
    .catch(error=>{initialPromise=undefined;throw error;});
}

function needsCatalogue(path:string,creating:boolean,operation:string|undefined,method:string,rawBody:Buffer|undefined){
  if(creating)return true;
  if(operation==='start'||operation==='next'||operation==='reset')return method==='POST';
  if(operation==='action'&&method==='POST'){
    try{return ['next','undo'].includes(JSON.parse(rawBody?.toString()??'').type);}
    catch{return false;}
  }
  return !/^\/api\/(?:me|rooms|individual)(?:\/|$)/.test(path);
}

async function identityFor(req:Request,local:boolean):Promise<Identity|null>{
  const token=/^Bearer ([\w.-]{20,4096})$/.exec(req.get('Authorization')??'')?.[1];
  const secret=req.get('X-Laboon-Session')??'';
  if(!token||!/^[a-f0-9]{64}$/.test(secret))return null;
  try{
    const appCheck=req.get('X-Firebase-AppCheck');
    if(!local&&!appCheck)return null;
    const [identity]=await Promise.all([
      getAuth().verifyIdToken(token),
      local?undefined:getAppCheck().verifyToken(appCheck!),
    ]);
    return identity.firebase.sign_in_provider==='anonymous'?null:{uid:identity.uid,secret};
  }catch{return null;}
}

async function principalFor(identity:Identity|null,scope:Scope,path:string,state:State):Promise<Principal|null>{
  if(!identity)return null;
  const {uid,secret}=identity;
  try{
    if(scope==='admin'){
      const access=await catalogue.getAdminGame(uid,secret,{gameId:'addadha'});
      return access.canEdit?{role:'admin',owner:uid}:null;
    }
    if(/^\/api\/(?:me|rooms|individual|catalog)(?:\/|$)/.test(path)){
      const active=Object.values(state.db.rooms).find(room=>room.owner===uid)?.platformMatch;
      if(active){
        const session=await getGameSession(uid,secret,{sessionId:active.sessionId});
        if(session.status==='active'&&session.gameId==='addadha'&&session.owner){
          return {role:'owner',owner:uid,activeMatch:session.sessionId};
        }
      }
    }
    await catalogue.getPlayableGame(uid,secret,{gameId:'addadha'});
    return {role:'owner',owner:uid};
  }catch{return null;}
}

function assetStore(local:boolean){
  const bucket=()=>getStorage().bucket(process.env.LABOON_STORAGE_BUCKET);
  const file=(name:string)=>bucket().file('development/addadha/assets/'+name);
  return {
    async readAsset(name:string){
      try{return await readFile(join(directory,'public/assets',name));}
      catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT'||local)throw error;}
      const [buffer]=await file(name).download();
      return buffer;
    },
    async writeAsset(name:string,image:Buffer){
      if(local)throw Error('اختبار التخزين المحلي غير مفعّل.');
      await file(name).save(image,{
        resumable:false,
        metadata:{contentType:name.endsWith('.png')?'image/png':'image/jpeg'},
      });
    },
  };
}

export async function handleAddadha(req:Request,res:Response,local:boolean):Promise<void>{
  res.set('X-Robots-Tag','noindex, nofollow').set('Cache-Control','no-store');
  if(!local&&process.env.GCLOUD_PROJECT!==development){res.status(404).send('Not found');return;}
  if(req.method!=='GET'&&req.method!=='POST'){res.status(405).send('Method not allowed');return;}
  if((req.rawBody?.length??0)>maxInput){res.status(413).json({error:'حجم الطلب يتجاوز الحد.'});return;}
  const requestOrigin=req.get('Origin');
  const allowed=local?['http://127.0.0.1:5001']:origins;
  if(req.method==='POST'&&(!requestOrigin||!allowed.includes(requestOrigin))){res.status(403).json({error:'مصدر الطلب غير مسموح.'});return;}
  const forwardedHost=(req.get('X-FH-Requested-Host')??req.get('X-Forwarded-Host'))?.split(',')[0]?.trim();
  const origin=allowed.find(value=>value===requestOrigin||new URL(value).host===forwardedHost)??allowed[0]!;
  const search=req.url.includes('?')?req.url.slice(req.url.indexOf('?')):'';
  const route=new URL(origin+(req.path.slice(base.length)||'/')+search);
  if(!/^\/[a-zA-Z0-9._/-]*$/.test(route.pathname)){res.status(404).send('Not found');return;}
  const scope=route.pathname.startsWith('/admin/api/')?'admin':'play';
  if(scope==='admin'){
    route.pathname=route.pathname.slice('/admin'.length);
    if(/^\/api\/(?:rooms|individual)(?:\/|$)/.test(route.pathname)){res.status(403).json({error:'افتح اللعبة من ألعابي لإدارة المباراة.'});return;}
  }
  const api=route.pathname.startsWith('/api/');
  if(req.method==='GET'&&route.pathname==='/api/health'){
    res.json({ok:true,storage:'Firebase',game:'addadha'});return;
  }
  if(req.method==='POST'&&!api){res.status(404).send('Not found');return;}
  const request:GameRequest={method:req.method,headers:req.headers,socket:{remoteAddress:req.ip||req.socket.remoteAddress||'unknown'},
    async *[Symbol.asyncIterator](){if(req.rawBody?.length)yield req.rawBody;}};
  try{
    const path=route.pathname;
    const roomPath=/^\/api\/(rooms|individual)\/([\w-]{1,128})(?:\/(\w+))?$/.exec(path);
    const roomId=roomPath?.[2];
    const operation=roomPath?.[3];
    const teamAction=req.method==='POST'&&roomPath?.[1]==='rooms'&&operation==='action';
    const identityPromise=api?identityFor(req,local):Promise.resolve(null);
    const db=getFirestore();
    const [module]=await Promise.all([runtimeModule(),api?ensureRoomsSeparated(db):undefined]);
    const creating=req.method==='POST'&&(path==='/api/rooms'||path==='/api/individual');
    const useCatalogue=api&&needsCatalogue(path,creating,operation,req.method,req.rawBody);
    const joining=req.method==='POST'&&roomPath?.[1]==='individual'&&operation==='join';
    const stateRef=db.doc('addadhaBeta/state');
    // Bank reads for game actions are read-only. Edits use their own transaction.
    const editsCatalogue=req.method==='POST'&&useCatalogue&&!roomId&&!creating;
    if(roomId&&req.method==='GET'&&!operation){
      const snapshot=roomFrom(await roomRef(db,roomId).get());
      if(snapshot&&transitionDue(snapshot.room)){
        const response=await db.runTransaction(tx=>execute(tx));
        response.send(res);
        return;
      }
      const response=await execute(undefined,snapshot,true);
      response.send(res);
      return;
    }
    async function execute(tx?:Transaction,loaded?:ReturnType<typeof roomFrom>,alreadyRead=false){
      const accountOwner=!roomId?(await identityPromise)?.uid:undefined;
      const owner=accountOwner?ownerRef(db,accountOwner):null;
      const ownedId=owner?(tx?await tx.get(owner):await owner.get()).get('roomId') as string|undefined:undefined;
      const targetId=roomId??ownedId;
      const ref=targetId?roomRef(db,targetId):null;
      const [previous,identity]=await Promise.all([
        alreadyRead?loaded:ref?(tx?tx.get(ref):ref.get()).then(roomFrom):undefined,
        identityPromise,
      ]);
      const before=previous?structuredClone(previous):undefined;
      const bank=useCatalogue?(editsCatalogue&&tx?await tx.get(stateRef):await stateRef.get()).get('compressed') as Buffer|undefined:undefined;
      const state:State=useCatalogue?(bank?unpack<State>(bank):structuredClone(await initialState())):
        {db:{rooms:{},history:{},categories:[]},previews:[],limits:[],joinLimits:[]};
      state.db.rooms=previous?{[previous.room.id]:previous.room}:{};
      const historyOwner=useCatalogue&&(creating||roomId)?previous?.room.owner??identity?.uid:undefined;
      const historyDoc=historyOwner?historyRef(db,historyOwner):null;
      const historyData=historyDoc?(tx?await tx.get(historyDoc):await historyDoc.get()).get('compressed') as Buffer|undefined:undefined;
      const oldHistory=historyOwner?historyData?unpack<Record<string,number>>(historyData):state.db.history[historyOwner]:undefined;
      if(historyOwner&&oldHistory)state.db.history={[historyOwner]:structuredClone(oldHistory)};
      const joinDoc=joining&&tx?joinLimitRef(db,request.socket.remoteAddress):null;
      const oldJoin=joinDoc&&tx?(await tx.get(joinDoc)).data() as Limit|undefined:undefined;
      if(useCatalogue&&!roomId&&!creating&&identity){
        const joined=await db.collection('addadhaRooms').where('individualAccounts','array-contains',identity.uid).get();
        for(const document of joined.docs){
          if(document.id!==targetId){
            const membership=roomFrom(document);
            if(membership)state.db.rooms[document.id]=membership.room;
          }
        }
      }
      const now=Date.now();
      const store:Store={db:state.db,mode:'Firebase',async save(){},
        previews:new Map(state.previews),
        limits:new Map(before?.limits.filter(([,value])=>now-value.start<60_000)),
        joinLimits:new Map(oldJoin?[[request.socket.remoteAddress,{...oldJoin}]]:[]),
        ...assetStore(local),
      };
      let touchedPlatform=false;
      const platform=async(owner:string,operation:(tx:Transaction,identity:Identity)=>Promise<PlatformMatch|void>)=>{
        if(!tx||!identity||identity.uid!==owner)throw Error('صلاحية صاحب المباراة مطلوبة.');
        touchedPlatform=true;
        return operation(tx,identity);
      };
      const runtime=module.createRuntime({store,cloud:true,
        async resolvePrincipal(_req,requestedScope,path){
          const room=targetId?state.db.rooms[targetId]:undefined;
          const match=room?.platformMatch;
          if(teamAction&&tx&&identity&&room?.owner===identity.uid&&match){
            // Check the owner's account session and active match in the move transaction.
            try{
              const [session,accountAllowed]=await Promise.all([
                requireActiveGameSessionInTransaction(tx,identity.uid,identity.secret,match.sessionId,true),
                accountRecord(identity.uid).then(()=>true,()=>false),
              ]);
              return accountAllowed&&session.gameId==='addadha'?{role:'owner',owner:identity.uid,activeMatch:match.sessionId}:null;
            }catch(error){if(error instanceof HttpsError)return null;throw error;}
          }
          return principalFor(identity,requestedScope,path,state);
        },
        lifecycle:{
          async start(_req,owner,operationId){
            const game=await platform(owner,async(transaction,{uid,secret})=>{
              const result=await createGameSessionInTransaction(transaction,uid,secret,{gameId:'addadha',operationId},'direct');
              if(result.status!=='active'||!result.owner)throw Error('تعذّر بدء مباراة عدّدها.');
              return {sessionId:result.sessionId,expiresAt:result.expiresAt};
            });
            return game!;
          },
          async finish(_req,owner,sessionId,action){
            if(!sessionId)return;
            await platform(owner,async(transaction,{uid,secret})=>{
              await finishGameSessionInTransaction(transaction,uid,secret,{sessionId,action});
            });
          },
        },
      });
      const response=new BufferedResponse();
      if(api&&(!roomId||tx))runtime.advance();
      const expired=!!before&&!state.db.rooms[before.room.id];
      try{await runtime.handle(request,response,route,origin,scope);}finally{runtime.close();}
      if(tx&&response.status>=400&&touchedPlatform)throw new RejectedMutation(response);
      let current=targetId?state.db.rooms[targetId]:undefined;
      if(creating&&response.status<400)current=Object.values(state.db.rooms).find(room=>room.id!==targetId);
      const sameRoom=before&&before.room.id===current?.id?before:undefined;
      const rotateSignal=sameRoom&&current?.revision!==sameRoom.room.revision&&(operation==='remove'||operation==='leave');
      const limits=[...store.limits];
      const saved=current?(sameRoom&&!rotateSignal?{...sameRoom,room:current,limits}:record(current,limits)):undefined;
      if(tx&&before&&(expired||response.status<400&&!current))deleteRoom(tx,db,before,!saved);
      if(tx&&response.status<400){
        if(saved&&JSON.stringify(saved)!==JSON.stringify(before)){
          writeRoom(tx,db,saved,sameRoom,saved.room.mode==='individual'?undefined:runtime.publicBoard(saved.room));
        }
        const history=historyOwner?store.db.history[historyOwner]:undefined;
        if(historyDoc&&history&&JSON.stringify(history)!==JSON.stringify(oldHistory))tx.set(historyDoc,{compressed:pack(history)});
        const joinLimit=store.joinLimits.get(request.socket.remoteAddress);
        if(joinDoc&&joinLimit&&JSON.stringify(joinLimit)!==JSON.stringify(oldJoin))tx.set(joinDoc,joinLimit);
        if(editsCatalogue){
          const next=pack({db:{...store.db,rooms:{}},previews:[...store.previews],limits:[],joinLimits:[]});
          if(!bank||!bank.equals(next))tx.set(stateRef,{compressed:next,roomsVersion:1},{merge:true});
        }
      }
      if(saved)response.includeSignal(saved.room.id,saved.signal);
      return response;
    }
    const response=await (req.method==='POST'?db.runTransaction(tx=>execute(tx)):execute());
    response.send(res);
  }catch(error){
    if(error instanceof RejectedMutation){error.response.send(res);return;}
    logger.error('Addadha request failed',{code:(error as NodeJS.ErrnoException)?.code??'internal'});
    res.status(503).json({error:'تعذّر الاتصال بعدّدها. أعد المحاولة.'});
  }
}
