import {getAppCheck} from 'firebase-admin/app-check';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore,type Transaction} from 'firebase-admin/firestore';
import {getStorage} from 'firebase-admin/storage';
import {logger} from 'firebase-functions';
import type {Request} from 'firebase-functions/v2/https';
import type {Response} from 'express';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gunzipSync,gzipSync} from 'node:zlib';
import {catalogue} from './game-catalogue-service';
import {createGameSessionInTransaction,finishGameSessionInTransaction,getGameSession} from './game-session-service';

const development='laboon-dev-dmm-2026';
const originDevelopment='https://'+development+'.web.app';
const origins=[originDevelopment,'https://'+development+'.firebaseapp.com'];
const base='/__addadha';
const directory=join(__dirname,'../addadha-runtime');
const maxInput=5*1024*1024;
const maxCompressedState=850_000;
type Scope='play'|'admin';
type Identity={uid:string;secret:string};
type Principal={role:'owner'|'admin';owner:string;activeMatch?:string};
type PlatformMatch={sessionId:string;expiresAt:number};
type Room={owner:string;platformMatch?:PlatformMatch};
type State={db:{rooms:Record<string,Room>};previews:[string,{expires:number}][];limits:[string,{start:number}][];joinLimits:[string,{start:number}][]};
type Store={
  db:State['db']; mode:string; save():Promise<void>;
  previews:Map<string,{expires:number}>; limits:Map<string,{start:number}>; joinLimits:Map<string,{start:number}>;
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
}):{handle(req:GameRequest,res:BufferedResponse,url:URL,origin:string,scope:Scope):Promise<void>;advance():void;close():void}};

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

async function identityFor(req:Request,local:boolean):Promise<Identity|null>{
  const token=/^Bearer ([\w.-]{20,4096})$/.exec(req.get('Authorization')??'')?.[1];
  const secret=req.get('X-Laboon-Session')??'';
  if(!token||!/^[a-f0-9]{64}$/.test(secret))return null;
  try{
    if(!local){
      const appCheck=req.get('X-Firebase-AppCheck');
      if(!appCheck)return null;
      await getAppCheck().verifyToken(appCheck);
    }
    const identity=await getAuth().verifyIdToken(token);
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
    const module=await runtimeModule();
    const identity=api?await identityFor(req,local):null;
    const db=getFirestore();
    const stateRef=db.doc('addadhaBeta/state');
    async function execute(tx?:Transaction){
      const saved=api?(tx?await tx.get(stateRef):await stateRef.get()).get('compressed') as Buffer|undefined:undefined;
      const state:State=saved?JSON.parse(gunzipSync(saved).toString()):structuredClone(await initialState());
      const now=Date.now();
      const store:Store={db:state.db,mode:'Firebase',async save(){},
        previews:new Map(state.previews),
        limits:new Map(state.limits.filter(([,value])=>now-value.start<60_000)),
        joinLimits:new Map(state.joinLimits.filter(([,value])=>now-value.start<60_000)),
        ...assetStore(local),
      };
      let touchedPlatform=false;
      const platform=async(owner:string,operation:(tx:Transaction,identity:Identity)=>Promise<PlatformMatch|void>)=>{
        if(!tx||!identity||identity.uid!==owner)throw Error('صلاحية صاحب المباراة مطلوبة.');
        touchedPlatform=true;
        return operation(tx,identity);
      };
      const runtime=module.createRuntime({store,cloud:true,
        resolvePrincipal:(_req,requestedScope,path)=>principalFor(identity,requestedScope,path,state),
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
      if(api)runtime.advance();
      await runtime.handle(request,response,route,origin,scope);
      runtime.close();
      if(tx&&response.status>=400&&touchedPlatform)throw new RejectedMutation(response);
      if(tx&&response.status<400){
        const next=gzipSync(JSON.stringify({db:store.db,previews:[...store.previews],limits:[...store.limits],joinLimits:[...store.joinLimits]}));
        if(next.length>maxCompressedState)throw Error('Addadha beta storage capacity exceeded.');
        if(!saved||!saved.equals(next))tx.set(stateRef,{compressed:next});
      }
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
