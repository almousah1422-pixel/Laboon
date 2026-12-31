import {randomBytes} from 'node:crypto';
import {getFirestore,FieldPath,type Transaction,type DocumentData,type DocumentSnapshot} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';
import {accountRecord,validatePlayerSessionInTransaction} from './session-service';
import {enforceRequestLimit} from './request-limits';
import {runtimeRegistered} from './game-registry-guard';
import {policyForNewGameSession} from './game-data-lifecycle';
import {gameDataPolicy} from './game-data-policy';
import {consumeGrant,subscriptionView} from './entitlement-policy';
import {digest,gameId,operationId,subscriptionRef} from './subscription-service';
import type {SubscriptionRecord} from '../../packages/shared-types/subscriptions.js' with {"resolution-mode":"import"};
import type {GameSessionStatus,GameSessionSummary,GameSessionView,GameSessionPage,SessionParticipant} from '../../packages/shared-types/game-sessions.js' with {"resolution-mode":"import"};
const db=getFirestore();
const live=(status:string)=>status==='waiting'||status==='active';
const sessionRef=(id:string)=>db.doc(`gameSessions/${id}`);
const secretRef=(id:string)=>db.doc(`gameSessionSecrets/${id}`);
const memberRef=(id:string,uid:string)=>sessionRef(id).collection('participants').doc(uid);
const pointerRef=(uid:string,id:string)=>db.doc(`gameSessionMemberships/${uid}/sessions/${id}`);
const lockRef=(uid:string,id:string)=>db.doc(`activeSessionLocks/${digest(`${uid}:${id}`)}`);
export function validateGameSessionId(value:unknown):asserts value is string{if(typeof value!=='string'||!/^[a-f0-9]{64}$/.test(value))throw new HttpsError('invalid-argument','معرف المباراة غير صالح.');}
function effectiveStatus(data:DocumentData,now:number):GameSessionStatus{return live(data.status)&&data.expiresAt<=now?'expired':data.status;}
function summary(id:string,data:DocumentData,uid:string,now:number):GameSessionSummary{return{sessionId:id,gameId:data.gameId,gameName:data.gameName||data.gameId,mode:data.mode||'direct',status:effectiveStatus(data,now),owner:data.uid===uid,createdAt:data.createdAt??data.startedAt,expiresAt:data.expiresAt,revision:data.revision||0,participantCount:data.participantCount||1};}
function participant(uid:string,name:string,host:boolean,now:number):SessionParticipant{return{uid,displayName:name.slice(0,80)||'لاعب',host,team:null,joinedAt:now};}
function memberView(doc:DocumentSnapshot):SessionParticipant{const data=doc.data()!;return{uid:doc.id,displayName:data.displayName||'لاعب',host:!!data.host,team:data.team??null,joinedAt:data.joinedAt};}
function settingsFrom(data:DocumentData|undefined){
  if(data?.enabled!==true||!Number.isInteger(data.maxMatchMinutes)||data.maxMatchMinutes<1||data.maxMatchMinutes>240)throw new HttpsError('failed-precondition','اللعبة غير متاحة لبدء مباراة.');
  const mode=data.sessionMode??'direct';const waitingMinutes=data.waitingMinutes??15;const minParticipants=data.minParticipants??2;const maxParticipants=data.maxParticipants??20;const teamCount=data.teamCount??0;
  if(!['direct','room'].includes(mode)||mode==='room'&&(!Number.isInteger(waitingMinutes)||waitingMinutes<1||waitingMinutes>60||!Number.isInteger(minParticipants)||minParticipants<2||!Number.isInteger(maxParticipants)||maxParticipants<minParticipants||maxParticipants>100||!Number.isInteger(teamCount)||teamCount<0||teamCount===1||teamCount>16||teamCount>maxParticipants))throw new HttpsError('failed-precondition','إعدادات تشغيل اللعبة غير مكتملة.');
  return{mode:mode as 'direct'|'room',waitingMinutes,minParticipants,maxParticipants,teamCount,maxMatchMinutes:data.maxMatchMinutes as number};
}
function debit(record:SubscriptionRecord|undefined,now:number){
  if(!record)throw new HttpsError('permission-denied','تحتاج إلى اشتراك صالح لبدء المباراة.');
  try{return consumeGrant(record,now);}catch(error){if(error instanceof Error&&error.message==='NO_ENTITLEMENT')throw new HttpsError('permission-denied','انتهت صلاحية الاشتراك أو المحاولات المتاحة.');throw error;}
}
async function joinedMembers(tx:Transaction,id:string){return(await tx.get(sessionRef(id).collection('participants').where('status','==','joined').limit(100))).docs.map(memberView);}
function toView(id:string,data:DocumentData,uid:string,now:number,participants:SessionParticipant[],inviteCode?:string):GameSessionView{return{...summary(id,data,uid,now),startedAt:data.startedAt??null,participants,...(data.uid===uid&&inviteCode?{inviteCode}:{}),minParticipants:data.minParticipants??1,maxParticipants:data.maxParticipants??1,teamCount:data.teamCount??0,serverNow:now};}
function requireMember(data:DocumentData|undefined,membership:DocumentData|undefined,uid:string){
  if(!data||(data.uid!==uid&&membership?.status!=='joined'))throw new HttpsError('permission-denied','المباراة غير متاحة لهذا الحساب.');
}
// All callers perform their reads before calling this mutation helper.
function expire(tx:Transaction,id:string,data:DocumentData,lock:DocumentSnapshot,now:number){
  if(!live(data.status)||data.expiresAt>now)return data;
  const next={...data,status:'expired',revision:(data.revision||0)+1,updatedAt:now};
  tx.update(sessionRef(id),{status:next.status,revision:next.revision,updatedAt:now});
  if(lock.data()?.matchId===id)tx.delete(lock.ref);
  tx.create(db.doc(`auditLogs/session-expired-${id}`),{action:'game-session.expired',actorUid:'session-expiry',sessionId:id,gameId:data.gameId,createdAt:now});
  return next;
}
async function context(tx:Transaction,id:string,uid:string,secret:unknown){
  await validatePlayerSessionInTransaction(tx,uid,secret);
  const [session,member,privateData]=await tx.getAll(sessionRef(id),memberRef(id,uid),secretRef(id));const data=session.data();requireMember(data,member.data(),uid);
  const [lock,participants]=await Promise.all([tx.get(lockRef(data!.uid,data!.gameId)),joinedMembers(tx,id)]);
  return{data:data!,lock,participants,inviteCode:privateData.data()?.inviteCode as string|undefined};
}
export async function createGameSession(uid:string,secret:unknown,input:{gameId?:unknown;operationId?:unknown},expectedMode?:'direct'|'room'):Promise<GameSessionView>{
  gameId(input.gameId);operationId(input.operationId);const game=input.gameId;const id=digest(`${uid}:${game}:${input.operationId}`);
  await enforceRequestLimit(uid,secret,'session-create',12);
  return db.runTransaction(tx=>createGameSessionInTransaction(tx,uid,secret,input,expectedMode));
}
// Internal only: compose the debit and the engine transition in a single commit.
// Call after all engine reads, before any engine writes. Not a callable endpoint.
export async function createGameSessionInTransaction(tx:Transaction,uid:string,secret:unknown,input:{gameId?:unknown;operationId?:unknown},expectedMode?:'direct'|'room'):Promise<GameSessionView>{
    gameId(input.gameId);operationId(input.operationId);const game=input.gameId;const id=digest(`${uid}:${game}:${input.operationId}`);
    const identity=await validatePlayerSessionInTransaction(tx,uid,secret);const now=Date.now();
    const [existing,lock,gameDoc,subscription,privateData]=await tx.getAll(sessionRef(id),lockRef(uid,game),db.doc(`games/${game}`),subscriptionRef(uid,game),secretRef(id));
    if(existing.exists){if(expectedMode&&(existing.data()!.mode||'direct')!==expectedMode)throw new HttpsError('failed-precondition','استخدم مسار التشغيل المناسب لهذه اللعبة.');const participants=await joinedMembers(tx,id);return toView(id,expire(tx,id,existing.data()!,lock,now),uid,now,participants,privateData.data()?.inviteCode);}
    const settings=settingsFrom(gameDoc.data());if(!runtimeRegistered(game,gameDoc.data()))throw new HttpsError('failed-precondition','اللعبة غير مسجلة للتشغيل في هذه النسخة.');if(expectedMode&&expectedMode!==settings.mode)throw new HttpsError('failed-precondition','استخدم مسار التشغيل المناسب لهذه اللعبة.');
    if(lock.data()?.expiresAt>now)throw new HttpsError('already-exists','لديك غرفة أو مباراة نشطة لهذه اللعبة.',{sessionId:lock.data()!.matchId,matchId:lock.data()!.matchId});
    // Read the old locked record before writes so expiry can be reconciled atomically.
    const old=lock.data()?.matchId?await tx.get(sessionRef(lock.data()!.matchId)):null;
    const record=subscription.data() as SubscriptionRecord|undefined;
    if(!record||subscriptionView(record,now).status!=='active')throw new HttpsError('permission-denied','تحتاج إلى اشتراك ومحاولات صالحة لإنشاء المباراة.');
    const room=settings.mode==='room';const host=participant(uid,identity.savedName,true,now);
    const data={uid,gameId:game,gameName:String(gameDoc.data()!.name||game),mode:settings.mode,status:room?'waiting':'active',createdAt:now,updatedAt:now,startedAt:room?null:now,expiresAt:now+(room?settings.waitingMinutes:settings.maxMatchMinutes)*60_000,maxMatchMinutes:settings.maxMatchMinutes,minParticipants:room?settings.minParticipants:1,maxParticipants:room?settings.maxParticipants:1,teamCount:room?settings.teamCount:0,participantCount:1,revision:1,operationId:input.operationId,gameDataRetention:policyForNewGameSession(game)};
    const sessionData=data;
    const consumption=room?null:debit(record,now);const inviteCode=room?randomBytes(16).toString('hex').toUpperCase():undefined;
    if(old?.exists)expire(tx,old.id,old.data()!,lock,now);
    tx.create(sessionRef(id),sessionData);tx.set(lockRef(uid,game),{matchId:id,expiresAt:data.expiresAt});
    tx.create(memberRef(id,uid),{...host,status:'joined'});tx.create(pointerRef(uid,id),{joinedAt:now});
    if(inviteCode){tx.create(secretRef(id),{inviteCode});tx.create(db.doc(`roomInvites/${digest(inviteCode)}`),{sessionId:id});}
    if(consumption){tx.set(subscriptionRef(uid,game),consumption.record);tx.create(db.doc(`subscriptionEvents/consume-${id}`),{action:'attempt.consumed',uid,gameId:game,grantId:consumption.grantId,consumed:consumption.consumed,matchId:id,createdAt:now});}
    tx.create(db.doc(`auditLogs/session-created-${id}`),{action:'game-session.created',actorUid:uid,sessionId:id,gameId:game,mode:settings.mode,createdAt:now});
    return toView(id,data,uid,now,[host],inviteCode);
}
export async function getGameSession(uid:string,secret:unknown,input:{sessionId?:unknown}):Promise<GameSessionView>{
  validateGameSessionId(input.sessionId);const id=input.sessionId;await accountRecord(uid);
  return db.runTransaction(async tx=>{const state=await context(tx,id,uid,secret);const now=Date.now();return toView(id,expire(tx,id,state.data,state.lock,now),uid,now,state.participants,state.inviteCode);});
}
export async function joinGameRoom(uid:string,secret:unknown,input:{inviteCode?:unknown;gameId:unknown}):Promise<GameSessionView>{
  if(typeof input.inviteCode!=='string'||!/^[A-Fa-f0-9]{32}$/.test(input.inviteCode.trim()))throw new HttpsError('invalid-argument','رمز الغرفة غير صالح.');
  gameId(input.gameId);
  const inviteCode=input.inviteCode.trim().toUpperCase();await enforceRequestLimit(uid,secret,'room-join',20);
  return db.runTransaction(async tx=>{
    const identity=await validatePlayerSessionInTransaction(tx,uid,secret);const now=Date.now();const invite=await tx.get(db.doc(`roomInvites/${digest(inviteCode)}`));
    if(!invite.exists)throw new HttpsError('failed-precondition','الغرفة غير متاحة للانضمام.');
    const id=invite.data()!.sessionId as string;
    const [session,member]=await tx.getAll(sessionRef(id),memberRef(id,uid));const data=session.data();
    if(!data||data.mode!=='room'||!live(effectiveStatus(data,now)))throw new HttpsError('failed-precondition','الغرفة غير متاحة للانضمام.');
    if(data.gameId!==input.gameId)throw new HttpsError('failed-precondition','رابط الدعوة لا يطابق اللعبة المحددة.');
    const participants=await joinedMembers(tx,id);
    // A current member may resume after the room starts; new arrivals may not join.
    if(member.data()?.status==='joined')return toView(id,data,uid,now,participants,data.uid===uid?inviteCode:undefined);
    if(data.status!=='waiting'||data.participantCount>=data.maxParticipants)throw new HttpsError('failed-precondition','الغرفة بدأت أو اكتمل عدد المشاركين.');
    const joined=participant(uid,identity.savedName,false,now);const next={...data,participantCount:data.participantCount+1,revision:data.revision+1,updatedAt:now};
    tx.set(memberRef(id,uid),{...joined,status:'joined'});tx.set(pointerRef(uid,id),{joinedAt:now});tx.update(sessionRef(id),{participantCount:next.participantCount,revision:next.revision,updatedAt:now});
    tx.create(db.collection('auditLogs').doc(),{action:'game-session.joined',actorUid:uid,sessionId:id,createdAt:now});
    return toView(id,next,uid,now,[...participants,joined]);
  });
}
export async function startGameRoom(uid:string,secret:unknown,input:{sessionId?:unknown}):Promise<GameSessionView>{
  validateGameSessionId(input.sessionId);const id=input.sessionId;await enforceRequestLimit(uid,secret,'session-change',60);
  return db.runTransaction(async tx=>{
    const state=await context(tx,id,uid,secret);const data=state.data;const now=Date.now();
    if(data.uid!==uid)throw new HttpsError('permission-denied','بدء الغرفة لصاحبها فقط.');
    if(data.status==='active'&&data.expiresAt>now)return toView(id,data,uid,now,state.participants,state.inviteCode);
    if(data.mode!=='room'||effectiveStatus(data,now)!=='waiting')throw new HttpsError('failed-precondition','الغرفة ليست في حالة انتظار صالحة.');
    const [game,subscription]=await tx.getAll(db.doc(`games/${data.gameId}`),subscriptionRef(uid,data.gameId));
    if(game.data()?.enabled!==true||!runtimeRegistered(data.gameId,game.data()))throw new HttpsError('failed-precondition','اللعبة موقوفة عن بدء مباريات جديدة.');
    if(state.participants.length<data.minParticipants)throw new HttpsError('failed-precondition','عدد المشاركين أقل من الحد المطلوب.');
    if(data.teamCount>0&&(state.participants.some(p=>p.team===null)||new Set(state.participants.map(p=>p.team)).size<data.teamCount))throw new HttpsError('failed-precondition','وزع المشاركين على جميع الفرق قبل البدء.');
    const consumption=debit(subscription.data() as SubscriptionRecord|undefined,now);const next={...data,status:'active',startedAt:now,expiresAt:now+data.maxMatchMinutes*60_000,revision:data.revision+1,updatedAt:now};
    tx.update(sessionRef(id),{status:next.status,startedAt:now,expiresAt:next.expiresAt,revision:next.revision,updatedAt:now});tx.set(lockRef(uid,data.gameId),{matchId:id,expiresAt:next.expiresAt});tx.set(subscriptionRef(uid,data.gameId),consumption.record);
    tx.create(db.doc(`subscriptionEvents/consume-${id}`),{action:'attempt.consumed',uid,gameId:data.gameId,grantId:consumption.grantId,consumed:consumption.consumed,matchId:id,createdAt:now});
    tx.create(db.doc(`auditLogs/session-started-${id}`),{action:'game-session.started',actorUid:uid,sessionId:id,createdAt:now});return toView(id,next,uid,now,state.participants,state.inviteCode);
  });
}
export async function assignGameSessionTeam(uid:string,secret:unknown,input:{sessionId?:unknown;participantUid?:unknown;team?:unknown}):Promise<GameSessionView>{
  validateGameSessionId(input.sessionId);const id=input.sessionId;
  if(typeof input.participantUid!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(input.participantUid)||!(input.team===null||Number.isInteger(input.team)))throw new HttpsError('invalid-argument','بيانات توزيع الفرق غير صالحة.');
  const participantUid=input.participantUid;const team=input.team as number|null;await enforceRequestLimit(uid,secret,'session-change',60);
  return db.runTransaction(async tx=>{
    const state=await context(tx,id,uid,secret);const data=state.data;const now=Date.now();
    if(data.uid!==uid)throw new HttpsError('permission-denied','توزيع الفرق لصاحب الغرفة فقط.');
    if(effectiveStatus(data,now)!=='waiting'||data.teamCount===0||!state.participants.some(p=>p.uid===participantUid)||team!==null&&(team<0||team>=data.teamCount))throw new HttpsError('failed-precondition','لا يمكن توزيع هذا المشارك على الفريق المطلوب.');
    const next={...data,revision:data.revision+1,updatedAt:now};tx.update(memberRef(id,participantUid),{team});tx.update(sessionRef(id),{revision:next.revision,updatedAt:now});
    return toView(id,next,uid,now,state.participants.map(p=>p.uid===participantUid?{...p,team}:p),state.inviteCode);
  });
}
export async function finishGameSession(uid:string,secret:unknown,input:{sessionId?:unknown;action?:unknown}):Promise<GameSessionView>{
  validateGameSessionId(input.sessionId);
  if(!['complete','close'].includes(String(input.action)))throw new HttpsError('invalid-argument','اختر إكمال المباراة أو إغلاقها.');
  await enforceRequestLimit(uid,secret,'session-change',60);
  return db.runTransaction(tx=>finishGameSessionInTransaction(tx,uid,secret,input));
}
export async function finishGameSessionInTransaction(tx:Transaction,uid:string,secret:unknown,input:{sessionId?:unknown;action?:unknown}):Promise<GameSessionView>{
  validateGameSessionId(input.sessionId);const id=input.sessionId;
  if(!['complete','close'].includes(String(input.action)))throw new HttpsError('invalid-argument','اختر إكمال المباراة أو إغلاقها.');
  const target=input.action==='complete'?'completed':'closed';
    const state=await context(tx,id,uid,secret);const data=state.data;const now=Date.now();
    if(data.uid!==uid)throw new HttpsError('permission-denied','إغلاق المباراة لصاحبها فقط.');
    if(data.status===target)return toView(id,data,uid,now,state.participants,state.inviteCode);
    if(!live(effectiveStatus(data,now))||target==='completed'&&data.status!=='active')throw new HttpsError('failed-precondition','لا يمكن إجراء هذا التغيير على حالة المباراة.');
    const next={...data,status:target,revision:data.revision+1,updatedAt:now};tx.update(sessionRef(id),{status:target,revision:next.revision,updatedAt:now,finishedAt:now});
    if(state.lock.data()?.matchId===id)tx.delete(state.lock.ref);
    tx.create(db.doc(`auditLogs/session-finished-${id}`),{action:`game-session.${target}`,actorUid:uid,sessionId:id,createdAt:now});return toView(id,next,uid,now,state.participants,state.inviteCode);
}
export async function leaveGameRoom(uid:string,secret:unknown,input:{sessionId?:unknown}):Promise<{left:true}>{
  validateGameSessionId(input.sessionId);const id=input.sessionId;await enforceRequestLimit(uid,secret,'session-change',60);
  return db.runTransaction(async tx=>{
    await validatePlayerSessionInTransaction(tx,uid,secret);const [session,member]=await tx.getAll(sessionRef(id),memberRef(id,uid));const data=session.data();
    if(!data||data.mode!=='room'||!member.exists)throw new HttpsError('permission-denied','الغرفة غير متاحة لهذا الحساب.');
    if(data.uid===uid)throw new HttpsError('failed-precondition','أغلق الغرفة بدل مغادرتها بصفتك صاحبها.');
    if(member.data()?.status==='left')return{left:true};
    tx.update(member.ref,{status:'left',leftAt:Date.now()});tx.delete(pointerRef(uid,id));tx.update(sessionRef(id),{participantCount:data.participantCount-1,revision:data.revision+1,updatedAt:Date.now()});
    tx.create(db.collection('auditLogs').doc(),{action:'game-session.left',actorUid:uid,sessionId:id,createdAt:Date.now()});return{left:true};
  });
}
export async function listMyGameSessions(uid:string,secret:unknown,input:{cursor?:unknown}):Promise<GameSessionPage>{
  if(input.cursor!==undefined&&input.cursor!==null)validateGameSessionId(input.cursor);const cursor=input.cursor as string|undefined;await accountRecord(uid);
  return db.runTransaction(async tx=>{
    await validatePlayerSessionInTransaction(tx,uid,secret);const now=Date.now();
    let query=db.collection(`gameSessionMemberships/${uid}/sessions`).orderBy('joinedAt','desc').orderBy(FieldPath.documentId(),'desc').limit(21);
    if(cursor){const start=await tx.get(pointerRef(uid,cursor));if(!start.exists)throw new HttpsError('invalid-argument','موضع الصفحة غير صالح.');query=query.startAfter(start);}
    const membership=await tx.get(query);const page=membership.docs.slice(0,20);const records=page.length?await tx.getAll(...page.map(doc=>sessionRef(doc.id))):[];
    return{items:records.filter(doc=>doc.exists).map(doc=>summary(doc.id,doc.data()!,uid,now)),nextCursor:membership.size>20?page.at(-1)!.id:null,serverNow:now};
  });
}
// Game modules call this before processing gameplay. Results/scoring remain game-specific.
export async function authorizeActiveGameSession(uid:string,secret:unknown,id:string,ownerOnly=false){
  const view=await getGameSession(uid,secret,{sessionId:id});
  if(view.status!=='active'||ownerOnly&&!view.owner)throw new HttpsError(ownerOnly&&!view.owner?'permission-denied':'failed-precondition','المباراة ليست نشطة أو لا تملك صلاحية هذه العملية.');
  return view;
}
// For game-specific protected writes: call accountRecord before starting the
// transaction, then use this helper inside the SAME transaction before writes.
export async function requireActiveGameSessionInTransaction(tx:Transaction,uid:string,secret:unknown,id:string,ownerOnly=false){
  validateGameSessionId(id);
  const [[session,member]]=await Promise.all([
    ownerOnly?tx.getAll(sessionRef(id)):tx.getAll(sessionRef(id),memberRef(id,uid)),
    validatePlayerSessionInTransaction(tx,uid,secret),
  ]);
  const data=session.data();requireMember(data,member?.data(),uid);
  if(effectiveStatus(data!,Date.now())!=='active'||ownerOnly&&data!.uid!==uid)throw new HttpsError(ownerOnly&&data!.uid!==uid?'permission-denied':'failed-precondition','المباراة ليست نشطة أو لا تملك صلاحية هذه العملية.');
  return {...summary(id,data!,uid,Date.now()),gameDataRetention:gameDataPolicy(data!.gameDataRetention)};
}

// Trusted engine adapter; no client can select an owner or bypass membership here.
// Read first, then invoke the returned mutation after all other transaction reads.
export async function prepareEngineSessionFinish(tx:Transaction,id:string,ownerUid:string,game:string){
  validateGameSessionId(id);
  const [snapshot,lock]=await tx.getAll(sessionRef(id),lockRef(ownerUid,game));const data=snapshot.data();
  if(!data||data.uid!==ownerUid||data.gameId!==game)throw new HttpsError('failed-precondition','جلسة المحرك غير متطابقة.');
  return (completed:boolean,now:number)=>{
    if(live(data.status)){
      const status=data.expiresAt<=now?'expired':completed?'completed':'closed';
      tx.update(snapshot.ref,{status,revision:(data.revision||0)+1,updatedAt:now,finishedAt:now});
      tx.create(db.doc(`auditLogs/session-finished-${id}`),{action:`game-session.${status}`,actorUid:'game-engine',sessionId:id,createdAt:now});
    }
    // Reconcile a legacy terminal session that retained its own lock. Never clear a newer match.
    if(lock.data()?.matchId===id)tx.delete(lock.ref);
  };
}
