import {getFirestore,FieldPath,type DocumentData} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';
import {accountRecord,validatePlayerSessionInTransaction} from './session-service';
import {accessInTransaction,assertPermission} from './permission-service';
import {enforceRequestLimit} from './request-limits';
import {digest,gameId,operationId,subscriptionRef} from './subscription-service';
import {subscriptionView} from './entitlement-policy';
import {gameRegistry} from './generated/game-registry';
import type {AccessProfile} from '../../packages/shared-types/permissions.js' with {"resolution-mode":"import"};
import type {GameDefinition,GamePresentation,ManagedGame,PublicGame,GameUpdateInput,PublicGamePage} from '../../packages/shared-types/games.js' with {"resolution-mode":"import"};
import type {SubscriptionRecord} from '../../packages/shared-types/subscriptions.js' with {"resolution-mode":"import"};
const db=getFirestore();
const canEdit=(access:AccessProfile,id:string)=>access.role==='super-admin'||access.role==='admin'&&access.permissions.includes('games.manage')&&access.gameIds.includes(id);
const canRead=(access:AccessProfile,id:string)=>access.role==='super-admin'||access.role==='admin'&&(access.permissions.includes('games.view')||canEdit(access,id));
function initial(def:GameDefinition){return{name:def.defaultName,description:'',instructions:'',audience:'',imageUrl:null,coverImageUrl:null,purchaseUrl:null,visible:false,enabled:false,order:0,revision:1,registryManaged:true,...Object.fromEntries(['sessionMode','maxMatchMinutes','waitingMinutes','minParticipants','maxParticipants','teamCount'].filter(key=>def.defaultSettings[key]!==undefined).map(key=>[key,def.defaultSettings[key]]))};}
function presentation(data:DocumentData):GamePresentation{return{name:data.name,description:data.description||'',instructions:data.instructions||'',audience:data.audience||'',imageUrl:data.imageUrl??null,coverImageUrl:data.coverImageUrl??null,purchaseUrl:data.purchaseUrl??null,order:data.order??0,visible:data.visible===true,enabled:data.enabled===true};}
function managed(def:GameDefinition,data:DocumentData,access:AccessProfile):ManagedGame{return{...presentation(data),id:def.id,version:def.version,type:def.type,playPath:def.playPath,adminPath:def.adminPath,revision:data.revision||1,canEdit:canEdit(access,def.id)};}
export function publicView(def:GameDefinition,data:DocumentData):PublicGame{const p=presentation(data);return{id:def.id,name:p.name,description:p.description,instructions:p.instructions,audience:p.audience,imageUrl:p.imageUrl,coverImageUrl:p.coverImageUrl,purchaseUrl:p.purchaseUrl,enabled:p.enabled,type:def.type};}
function text(value:unknown,label:string,max:number,required=false){if(typeof value!=='string'||value.length>max||required&&!value.trim())throw new HttpsError('invalid-argument',`حقل ${label} غير صالح.`);return value.trim();}
function url(value:unknown){if(value===null||value==='')return null;if(typeof value!=='string'||value.length>2048)throw new HttpsError('invalid-argument','الرابط غير صالح.');try{const parsed=new URL(value);if(parsed.protocol!=='https:'||parsed.username||parsed.password)throw Error();return parsed.href;}catch{throw new HttpsError('invalid-argument','استخدم رابط HTTPS صالحًا دون بيانات دخول.');}}
function coverUrl(value:unknown,id:string){const valueUrl=url(value);if(valueUrl===null)return null;let parsed:URL,path='';try{parsed=new URL(valueUrl);path=decodeURIComponent(parsed.pathname.slice(parsed.pathname.indexOf('/o/')+3));}catch{throw new HttpsError('invalid-argument','رابط غلاف اللعبة غير صالح.');}const bucket=process.env.LABOON_STORAGE_BUCKET;if(parsed.origin!=='https://firebasestorage.googleapis.com'||!parsed.pathname.startsWith(`/v0/b/${bucket}/o/`)||!path.startsWith(`game-covers/${id}/`)||parsed.searchParams.get('alt')!=='media'||!parsed.searchParams.has('token'))throw new HttpsError('invalid-argument','استخدم غلافًا مرفوعًا إلى مساحة أغلفة اللعبة في لعبون.');return valueUrl;}
function validatedPresentation(value:unknown,id:string):GamePresentation{
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(key=>!['name','description','instructions','audience','imageUrl','coverImageUrl','purchaseUrl','order','visible','enabled'].includes(key)))throw new HttpsError('invalid-argument','بيانات اللعبة تحتوي حقولًا غير معتمدة.');
  const p=value as Record<string,unknown>;
  if(typeof p.visible!=='boolean'||typeof p.enabled!=='boolean'||!Number.isInteger(p.order)||(p.order as number)<0||(p.order as number)>10000)throw new HttpsError('invalid-argument','حالة الظهور أو التشغيل أو الترتيب غير صالحة.');
  const result={name:text(p.name,'الاسم',80,true),description:text(p.description,'الوصف',500),instructions:text(p.instructions,'التعليمات',4000),audience:text(p.audience,'المشاركين',160),imageUrl:url(p.imageUrl),coverImageUrl:coverUrl(p.coverImageUrl,id),purchaseUrl:url(p.purchaseUrl),order:p.order as number,visible:p.visible,enabled:p.enabled};
  return result;
}
// The factory accepts trusted, code-owned definitions. HTTP input can never add a game.
export function createGameCatalogueService(registry:readonly GameDefinition[]){
  const definitions=new Map(registry.map(def=>[def.id,def]));
  function definition(id:unknown){gameId(id);const def=definitions.get(id);if(!def)throw new HttpsError('not-found','اللعبة غير مسجلة في هذه النسخة.');return def;}
  async function listAdminGames(uid:string,secret:unknown){
    await accountRecord(uid);
    return db.runTransaction(async tx=>{
      const access=await accessInTransaction(tx,uid,secret);const permitted=registry.filter(def=>canRead(access,def.id));
      if(access.role==='player'||!(access.role==='super-admin'||access.permissions.some(p=>['games.view','games.manage'].includes(p))))throw new HttpsError('permission-denied','لا تملك صلاحية عرض إدارة الألعاب.');
      const docs=permitted.length?await tx.getAll(...permitted.map(def=>db.doc(`games/${def.id}`))):[];
      const settings=permitted.length?await tx.getAll(...permitted.map(def=>db.doc(`gameSettings/${def.id}`))):[];
      const now=Date.now();const result=permitted.map((def,index)=>{
        const data=docs[index].data()||initial(def);
        if(!docs[index].exists){tx.create(docs[index].ref,{...data,createdAt:now,updatedAt:now});tx.create(db.collection('auditLogs').doc(),{action:'game.initialized',gameId:def.id,actorUid:uid,createdAt:now});}
        if(!settings[index].exists)tx.create(settings[index].ref,{values:def.defaultSettings,initializedWithVersion:def.version,createdAt:now});
        return managed(def,data,access);
      });return{items:result.sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id))};
    });
  }
  async function getAdminGame(uid:string,secret:unknown,input:{gameId?:unknown}){
    const def=definition(input.gameId);await accountRecord(uid);
    return db.runTransaction(async tx=>{const access=await accessInTransaction(tx,uid,secret);if(!canRead(access,def.id))throw new HttpsError('permission-denied','لا تملك صلاحية عرض هذه اللعبة.');const data=(await tx.get(db.doc(`games/${def.id}`))).data();if(!data)throw new HttpsError('failed-precondition','افتح قائمة إدارة الألعاب لتهيئة اللعبة أولًا.');return managed(def,data,access);});
  }
  async function updateAdminGame(uid:string,secret:unknown,input:Partial<GameUpdateInput>){
    const def=definition(input.gameId);operationId(input.operationId);const op=input.operationId;
    if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision!<1)throw new HttpsError('invalid-argument','إصدار التعديل غير صالح.');
    const next=validatedPresentation(input.presentation,def.id);const fingerprint=digest(JSON.stringify({gameId:def.id,expectedRevision:input.expectedRevision,presentation:next}));
    await enforceRequestLimit(uid,secret,'game-edit',30);
    return db.runTransaction(async tx=>{
      const access=await accessInTransaction(tx,uid,secret);assertPermission(access,'games.manage',def.id);
      const ref=db.doc(`games/${def.id}`);const opRef=db.doc(`gameAdminOperations/${digest(uid)}-${op}`);const [current,operation]=await tx.getAll(ref,opRef);
      if(operation.exists){if(operation.data()!.fingerprint!==fingerprint)throw new HttpsError('already-exists','معرف العملية مستخدم لتعديل آخر.');return operation.data()!.result as ManagedGame;}
      const old=current.data();if(!old||old.revision!==input.expectedRevision)throw new HttpsError('failed-precondition','تغيرت بيانات اللعبة. أعد تحميلها قبل الحفظ.');
      const now=Date.now();const data={...old,...next,revision:old.revision+1,updatedAt:now,updatedBy:uid};const result=managed(def,data,access);
      tx.update(ref,{...next,revision:data.revision,updatedAt:now,updatedBy:uid});tx.create(opRef,{fingerprint,result,createdAt:now});
      tx.create(db.doc(`auditLogs/game-edit-${digest(uid)}-${op}`),{action:'game.presentation.updated',actorUid:uid,gameId:def.id,previous:presentation(old),next,revision:data.revision,createdAt:now});return result;
    });
  }
  async function listPublicGames(input:{cursor?:unknown}):Promise<PublicGamePage>{
    if(input.cursor!==undefined&&input.cursor!==null)gameId(input.cursor);
    const cursor=input.cursor as string|undefined;
    let anchor:DocumentData|undefined;
    if(cursor){if(!definitions.has(cursor))throw new HttpsError('invalid-argument','تغير ترتيب القائمة. أعد تحميل الألعاب.');anchor=(await db.doc('games/'+cursor).get()).data();if(anchor?.visible!==true)throw new HttpsError('invalid-argument','تغير ترتيب القائمة. أعد تحميل الألعاب.');}
    // Firestore supports at most 30 disjunctions. Query trusted registry partitions,
    // merge the bounded candidates, and use a single global (order, id) cursor.
    const groups:GameDefinition[][]=[];for(let at=0;at<registry.length;at+=30)groups.push(registry.slice(at,at+30) as GameDefinition[]);
    const batches=await Promise.all(groups.map(async group=>{
      let query=db.collection('games').where(FieldPath.documentId(),'in',group.map(g=>g.id)).where('visible','==',true).orderBy('order').orderBy(FieldPath.documentId()).limit(21);
      if(cursor)query=query.startAfter(anchor!.order??0,cursor);
      return (await query.get()).docs.map(doc=>({def:definitions.get(doc.id)!,data:doc.data()}));
    }));
    const candidates=batches.flat().sort((a,b)=>(a.data.order??0)-(b.data.order??0)||(a.def.id<b.def.id?-1:a.def.id>b.def.id?1:0));
    const page=candidates.slice(0,20);
    return {items:page.map(({def,data})=>publicView(def,data)),nextCursor:candidates.length>20?page.at(-1)!.def.id:null};
  }
  async function getPublicGame(input:{gameId?:unknown}){const def=definition(input.gameId);const data=(await db.doc(`games/${def.id}`).get()).data();if(data?.visible!==true)throw new HttpsError('not-found','اللعبة غير متاحة للعرض.');return publicView(def,data);}
  async function getPlayableGame(uid:string,secret:unknown,input:{gameId?:unknown}){
    const def=definition(input.gameId);await accountRecord(uid);
    return db.runTransaction(async tx=>{await validatePlayerSessionInTransaction(tx,uid,secret);const [game,subscription]=await tx.getAll(db.doc(`games/${def.id}`),subscriptionRef(uid,def.id));const record=subscription.data() as SubscriptionRecord|undefined;if(game.data()?.enabled!==true||!record||subscriptionView(record,Date.now()).status!=='active')throw new HttpsError('failed-precondition','لا توجد صلاحية لعب متاحة الآن لهذه اللعبة.');return publicView(def,game.data()!);});
  }
  return{listAdminGames,getAdminGame,updateAdminGame,listPublicGames,getPublicGame,getPlayableGame};
}
export const catalogue=createGameCatalogueService(gameRegistry);
