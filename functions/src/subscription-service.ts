import {createHash,randomUUID} from 'node:crypto';
import {getFirestore,FieldPath} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';
import {accountRecord,validatePlayerSessionInTransaction} from './session-service';
import {hashActivationCode} from './activation-code-format.js';
import {enforceRequestLimit} from './request-limits';
import {runtimeRegistered} from './game-registry-guard';
import {addGrant,subscriptionView} from './entitlement-policy';
import type {CodeTerms,SubscriptionRecord,ActivationPreview,ActivationResult,SubscriptionPage} from '../../packages/shared-types/subscriptions.js' with {"resolution-mode":"import"};
const db=getFirestore();
export const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
export function operationId(value:unknown):asserts value is string{
  if(typeof value!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value))throw new HttpsError('invalid-argument','معرف العملية غير صالح.');
}
export function gameId(value:unknown):asserts value is string{
  if(typeof value!=='string'||!/^[a-z0-9][a-z0-9-]{0,63}$/.test(value))throw new HttpsError('invalid-argument','معرف اللعبة غير صالح.');
}
export function codeHash(value:unknown){
  const hash=hashActivationCode(value);
  if(!hash)throw new HttpsError('invalid-argument','أدخل كود التفعيل بصورته الصحيحة.');
  return hash;
}
function termsFrom(data:FirebaseFirestore.DocumentData|undefined,now:number):CodeTerms{
  const unavailable=()=>new HttpsError('failed-precondition','الكود غير متاح للتفعيل. تحقق من الكود أو تواصل مع جهة الشراء.');
  if(!data||data.status!=='unused'||(data.activationExpiresAt!==null&&(!Number.isSafeInteger(data.activationExpiresAt)||data.activationExpiresAt<=now)))throw unavailable();
  if(!Array.isArray(data.gameIds)||data.gameIds.length<1||data.gameIds.length>10||new Set(data.gameIds).size!==data.gameIds.length)throw unavailable();
  data.gameIds.forEach(gameId);
  if(data.durationDays!==null&&(!Number.isInteger(data.durationDays)||data.durationDays<1||data.durationDays>3650))throw unavailable();
  if(data.attempts!==null&&(!Number.isInteger(data.attempts)||data.attempts<1||data.attempts>1_000_000))throw unavailable();
  if(data.durationDays===null&&data.attempts===null)throw unavailable();
  if(typeof data.batchId!=='string'||data.batchId.length>128)throw unavailable();
  return{gameIds:data.gameIds,durationDays:data.durationDays,attempts:data.attempts,activationExpiresAt:data.activationExpiresAt,batchId:data.batchId};
}
const termsFingerprint=(terms:CodeTerms)=>digest(JSON.stringify(terms));
const limitCodeRequest=(uid:string,secret:unknown)=>enforceRequestLimit(uid,secret,'code',10);
export const subscriptionRef=(uid:string,id:string)=>db.doc(`subscriptions/${uid}/games/${id}`);
function proposed(previous:SubscriptionRecord|undefined,id:string,name:string,grantId:string,terms:CodeTerms,now:number){
  try{return addGrant(previous,id,name,grantId,terms.durationDays,terms.attempts,now);}
  catch(error){if(error instanceof Error&&['GRANT_LIMIT','DATE_LIMIT'].includes(error.message))throw new HttpsError('resource-exhausted','بلغ الاشتراك حد المنح المتزامنة أو المدة المسموح بها. تواصل مع الدعم.');throw error;}
}
export async function previewActivationCode(uid:string,secret:unknown,input:{code?:unknown}):Promise<ActivationPreview>{
  const hash=codeHash(input.code);await limitCodeRequest(uid,secret);
  return db.runTransaction(async tx=>{
    await validatePlayerSessionInTransaction(tx,uid,secret);const now=Date.now();
    const terms=termsFrom((await tx.get(db.doc(`activationCodes/${hash}`))).data(),now);
    const games=await tx.getAll(...terms.gameIds.map(id=>db.doc(`games/${id}`)));
    const subscriptions=await tx.getAll(...terms.gameIds.map(id=>subscriptionRef(uid,id)));
    if(games.some(g=>!g.exists||g.data()?.enabled!==true||!runtimeRegistered(g.id,g.data())))throw new HttpsError('failed-precondition','إحدى الألعاب المشمولة غير متاحة للتفعيل حاليًا.');
    const previewId=randomUUID();const expiresAt=now+5*60_000;
    const views=terms.gameIds.map((id,i)=>subscriptionView(proposed(subscriptions[i].data() as SubscriptionRecord|undefined,id,String(games[i].data()!.name||id),'preview',terms,now),now));
    tx.set(db.doc(`activationPreviews/${digest(uid)}-${hash}`),{previewId,fingerprint:termsFingerprint(terms),expiresAt,createdAt:now});
    return{previewId,expiresAt,durationDays:terms.durationDays,attempts:terms.attempts,games:views};
  });
}
export async function redeemActivationCode(uid:string,secret:unknown,input:{code?:unknown;previewId?:unknown;operationId?:unknown}):Promise<ActivationResult>{
  const hash=codeHash(input.code);operationId(input.operationId);operationId(input.previewId);
  const op=input.operationId;const previewId=input.previewId;
  await limitCodeRequest(uid,secret);
  return db.runTransaction(async tx=>{
    await validatePlayerSessionInTransaction(tx,uid,secret);const now=Date.now();
    const opRef=db.doc(`activationOperations/${digest(uid)}-${op}`);
    const codeRef=db.doc(`activationCodes/${hash}`);
    const [operation,code,preview]=await tx.getAll(opRef,codeRef,db.doc(`activationPreviews/${digest(uid)}-${hash}`));
    if(operation.exists){
      if(operation.data()!.codeHash!==hash||operation.data()!.previewId!==previewId)throw new HttpsError('already-exists','معرف العملية مستخدم لطلب آخر.');
      return operation.data()!.result as ActivationResult;
    }
    const terms=termsFrom(code.data(),now);const proof=preview.data();
    if(!proof||proof.previewId!==previewId||proof.expiresAt<=now||proof.fingerprint!==termsFingerprint(terms))throw new HttpsError('failed-precondition','أعد معاينة الكود قبل تأكيد التفعيل.');
    const games=await tx.getAll(...terms.gameIds.map(id=>db.doc(`games/${id}`)));
    const subscriptions=await tx.getAll(...terms.gameIds.map(id=>subscriptionRef(uid,id)));
    if(games.some(g=>!g.exists||g.data()?.enabled!==true||!runtimeRegistered(g.id,g.data())))throw new HttpsError('failed-precondition','إحدى الألعاب المشمولة غير متاحة للتفعيل حاليًا.');
    const records=terms.gameIds.map((id,i)=>proposed(subscriptions[i].data() as SubscriptionRecord|undefined,id,String(games[i].data()!.name||id),hash,terms,now));
    const result={activatedAt:now,games:records.map(record=>subscriptionView(record,now))};
    for(const [i,id] of terms.gameIds.entries()){
      tx.set(subscriptionRef(uid,id),records[i]);
      tx.create(db.doc(`subscriptionEvents/grant-${digest(uid)}-${op}-${id}`),{action:'subscription.granted',uid,gameId:id,grantId:hash,durationDays:terms.durationDays,attempts:terms.attempts,expiresAt:records[i].grants.at(-1)!.expiresAt,createdAt:now});
    }
    tx.update(codeRef,{status:'redeemed',redeemedBy:uid,redeemedAt:now});
    tx.create(db.doc(`codeRedemptions/${hash}`),{uid,batchId:terms.batchId,gameIds:terms.gameIds,createdAt:now});
    tx.create(db.doc(`accountActivity/${uid}/entries/activation-${op}`),{kind:'code.redeemed',actorUid:uid,batchId:terms.batchId,createdAt:now});
    tx.create(opRef,{codeHash:hash,previewId,result,createdAt:now});
    tx.create(db.doc(`auditLogs/activation-${digest(uid)}-${op}`),{action:'code.redeemed',actorUid:uid,gameIds:terms.gameIds,batchId:terms.batchId,createdAt:now});
    return result;
  });
}
export async function listMySubscriptions(uid:string,secret:unknown,input:{cursor?:unknown}):Promise<SubscriptionPage>{
  if(input.cursor!==undefined&&input.cursor!==null)gameId(input.cursor);
  const cursor=input.cursor as string|undefined;await accountRecord(uid);
  return db.runTransaction(async tx=>{
    await validatePlayerSessionInTransaction(tx,uid,secret);
    let query=db.collection(`subscriptions/${uid}/games`).orderBy(FieldPath.documentId()).limit(21);
    if(cursor)query=query.startAfter(cursor);
    const records=await tx.get(query);const page=records.docs.slice(0,20);const now=Date.now();
    const games=page.length?await tx.getAll(...page.map(doc=>db.doc(`games/${doc.id}`))):[];
    return{items:page.map((doc,i)=>{const game=games[i].data();return{...subscriptionView(doc.data() as SubscriptionRecord,now,game?.enabled===true&&runtimeRegistered(doc.id,game)),imageUrl:game?.imageUrl||null,coverImageUrl:game?.coverImageUrl||null,purchaseUrl:game?.purchaseUrl||null};}),nextCursor:records.size>20?page.at(-1)!.id:null,serverNow:now};
  });
}
