import {getAuth,type UserRecord} from 'firebase-admin/auth';
import {getFirestore,FieldPath,Timestamp,type DocumentData,type Query,type Transaction} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';
import {accountRecord,validateSessionInTransaction,normalizeAccountSearch} from './session-service';
import {accessInTransaction,assertPermission,ALL_PERMISSIONS,getMyAccess} from './permission-service';
import {enforceRequestLimit} from './request-limits';
import {digest,gameId,operationId,subscriptionRef} from './subscription-service';
import {addGrant,subscriptionView} from './entitlement-policy';
import {runtimeRegistered} from './game-registry-guard';
import type {AccessProfile} from '../../packages/shared-types/permissions.js' with {"resolution-mode":"import"};
import type {AccountSearch,AdminAccount,AdminAccountPage,AdminAccountUpdate,AccountRole,SubscriptionAdjustment,ManagedSubscription,AccountActivity,AccountRecordPage} from '../../packages/shared-types/admin-accounts.js' with {"resolution-mode":"import"};
import type {SubscriptionRecord} from '../../packages/shared-types/subscriptions.js' with {"resolution-mode":"import"};
const db=getFirestore();
export function accountUid(value:unknown):asserts value is string{if(typeof value!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(value))throw new HttpsError('invalid-argument','حدد معرف UID صالحًا للحساب.');}
function roleView(data:DocumentData|undefined,full:boolean):AccountRole{return{role:data?.role==='super-admin'?'super-admin':data?.role==='admin'?'admin':'player',active:!!data?.active,permissions:full&&Array.isArray(data?.permissions)?data.permissions.filter((p:any)=>ALL_PERMISSIONS.includes(p)):[],gameIds:full&&Array.isArray(data?.gameIds)?data.gameIds:[],revision:data?.revision||0};}
const has=(access:AccessProfile,p:'accounts.edit'|'subscriptions.manage')=>access.role==='super-admin'||access.role==='admin'&&access.permissions.includes(p);
const staffProtected=(access:AccessProfile,role:DocumentData|undefined)=>role?.role==='super-admin'||role?.role==='admin'&&role.active&&access.role!=='super-admin';
async function authUser(uid:string){try{return await getAuth().getUser(uid);}catch(error){if((error as {code?:string}).code==='auth/user-not-found')return null;throw error;}}
async function subscriptionSamples(uid:string){const docs=(await db.collection(`subscriptions/${uid}/games`).orderBy(FieldPath.documentId()).limit(6).get()).docs;const page=docs.slice(0,5);const games=page.length?await db.getAll(...page.map(doc=>db.doc(`games/${doc.id}`))):[];return{subscriptions:page.map((doc,i)=>subscriptionView(doc.data() as SubscriptionRecord,Date.now(),games[i].data()?.enabled===true)),moreSubscriptions:docs.length>5};}
async function accountView(uid:string,data:DocumentData,user:UserRecord|null,role:DocumentData|undefined,access:AccessProfile,actorUid:string):Promise<AdminAccount>{return{uid,displayName:data.displayNameOverride??data.displayName??user?.displayName??'',email:user?.email||user?.providerData.find(provider=>provider.providerId==='google.com')?.email||data.email||null,providers:user?user.providerData.map(p=>p.providerId):data.providers||[],createdAt:data.createdAt?.toMillis?.()||Date.parse(user?.metadata.creationTime||'')||0,disabled:!!data.disabled,providerDisabled:!!user?.disabled,authMissing:!user,adminRevision:data.adminRevision||0,role:roleView(role,access.role==='super-admin'),canEdit:!!user&&has(access,'accounts.edit')&&actorUid!==uid&&!staffProtected(access,role),canManageSubscriptions:!!user&&has(access,'subscriptions.manage')&&!staffProtected(access,role),...await subscriptionSamples(uid)};}
function searchInput(input:AccountSearch){
  if(input.search!==undefined&&(typeof input.search!=='string'||input.search.length>254))throw new HttpsError('invalid-argument','عبارة البحث غير صالحة.');
  const result={search:(input.search||'').trim(),field:input.field||'name',status:input.status||'all',provider:input.provider||'all',sort:input.sort||'newest',cursor:input.cursor};
  if(!['name','email','uid'].includes(result.field)||!['all','active','disabled'].includes(result.status)||!['all','password','google.com','apple.com'].includes(result.provider)||!['newest','oldest','name','email'].includes(result.sort))throw new HttpsError('invalid-argument','اختيارات البحث غير صالحة.');if(result.cursor)accountUid(result.cursor);return result;
}
export async function listAdminAccounts(actorUid:string,secret:unknown,input:AccountSearch):Promise<AdminAccountPage>{
  const filters=searchInput(input);await accountRecord(actorUid);
  const result=await db.runTransaction(async tx=>{
    const access=await accessInTransaction(tx,actorUid,secret);assertPermission(access,'accounts.view');
    if(filters.field==='uid'&&filters.search){accountUid(filters.search);const [profile,role]=await tx.getAll(db.doc(`users/${filters.search}`),db.doc(`adminRoles/${filters.search}`));return{access,rows:[{uid:filters.search,data:profile.data()||{},role:role.data()}],nextCursor:null};}
    let query:Query=db.collection('users');if(filters.status!=='all')query=query.where('disabled','==',filters.status==='disabled');if(filters.provider!=='all')query=query.where('providers','array-contains',filters.provider);
    const prefix=normalizeAccountSearch(filters.search);const field=prefix?(filters.field==='email'?'searchEmail':'searchName'):filters.sort==='name'?'searchName':filters.sort==='email'?'searchEmail':'createdAt';const direction=prefix||['name','email','oldest'].includes(filters.sort)?'asc':'desc';
    query=query.orderBy(field,direction).orderBy(FieldPath.documentId(),direction);if(prefix)query=query.startAt(prefix).endAt(`${prefix}\uf8ff`);
    if(filters.cursor){const cursor=await tx.get(db.doc(`users/${filters.cursor}`));if(!cursor.exists)throw new HttpsError('invalid-argument','موضع الصفحة غير صالح.');query=query.startAfter(cursor);}
    const profiles=await tx.get(query.limit(21));const page=profiles.docs.slice(0,20);const roles=page.length?await tx.getAll(...page.map(doc=>db.doc(`adminRoles/${doc.id}`))):[];
    return{access,rows:page.map((doc,i)=>({uid:doc.id,data:doc.data(),role:roles[i].data()})),nextCursor:profiles.size>20?page.at(-1)!.id:null};
  });
  const identities=result.rows.length?await getAuth().getUsers(result.rows.map(row=>({uid:row.uid}))):{users:[]};
  const items=await Promise.all(result.rows.map(async row=>{const user=identities.users.find(u=>u.uid===row.uid)||null;if(!user&&!Object.keys(row.data).length)return null;if(filters.status!=='all'&&!!row.data.disabled!==(filters.status==='disabled'))return null;if(filters.provider!=='all'&&!(user?.providerData.map(p=>p.providerId)||row.data.providers||[]).includes(filters.provider))return null;return accountView(row.uid,row.data,user,row.role,result.access,actorUid);}));
  return{items:items.filter((item):item is AdminAccount=>item!==null),nextCursor:result.nextCursor};
}
export async function getAdminAccount(actorUid:string,secret:unknown,input:{targetUid?:unknown}):Promise<AdminAccount>{
  accountUid(input.targetUid);const uid=input.targetUid;await accountRecord(actorUid);
  const state=await db.runTransaction(async tx=>{const access=await accessInTransaction(tx,actorUid,secret);assertPermission(access,'accounts.view');const [profile,role]=await tx.getAll(db.doc(`users/${uid}`),db.doc(`adminRoles/${uid}`));return{access,data:profile.data()||{},role:role.data(),exists:profile.exists};});
  const user=await authUser(uid);if(!user&&!state.exists)throw new HttpsError('not-found','الحساب غير موجود.');return accountView(uid,state.data,user,state.role,state.access,actorUid);
}
function reason(value:unknown){if(typeof value!=='string'||!value.trim()||value.length>300)throw new HttpsError('invalid-argument','اكتب سبب العملية بحد أقصى 300 محرف.');return value.trim();}
export async function updateAdminAccount(actorUid:string,secret:unknown,input:AdminAccountUpdate){
  accountUid(input.targetUid);operationId(input.operationId);const uid=input.targetUid;const op=input.operationId;const note=reason(input.reason);
  if(!Number.isInteger(input.expectedRevision)||input.expectedRevision<0||(input.disabled===undefined&&input.displayName===undefined)||input.disabled!==undefined&&typeof input.disabled!=='boolean'||input.displayName!==undefined&&(typeof input.displayName!=='string'||!input.displayName.trim()||input.displayName.length>80))throw new HttpsError('invalid-argument','بيانات تعديل الحساب غير صالحة.');
  if(Object.keys(input).some(key=>!['targetUid','expectedRevision','operationId','reason','disabled','displayName','sessionSecret'].includes(key)))throw new HttpsError('invalid-argument','تعديل أدوار الحساب أو بيانات الدخول غير متاح بهذه العملية.');
  await enforceRequestLimit(actorUid,secret,'account-edit',30);assertPermission(await getMyAccess(actorUid,secret),'accounts.edit');const identity=await authUser(uid);if(!identity)throw new HttpsError('not-found','حساب الدخول غير موجود.');
  const patch={...(input.disabled!==undefined?{disabled:input.disabled}:{}),...(input.displayName!==undefined?{displayName:input.displayName.trim()}:{}),reason:note};const fingerprint=digest(JSON.stringify({uid,expectedRevision:input.expectedRevision,...patch}));
  return db.runTransaction(async tx=>{
    const access=await accessInTransaction(tx,actorUid,secret);assertPermission(access,'accounts.edit');const ref=db.doc(`users/${uid}`);const opRef=db.doc(`accountAdminOperations/${digest(actorUid)}-${op}`);
    const [profile,role,operation,session]=await tx.getAll(ref,db.doc(`adminRoles/${uid}`),opRef,db.doc(`accountSessions/${uid}`));
    if(actorUid===uid||staffProtected(access,role.data()))throw new HttpsError('failed-precondition','لا يمكنك تعديل هذا الحساب الإداري من هذه العملية.');
    if(operation.exists){if(operation.data()!.fingerprint!==fingerprint)throw new HttpsError('already-exists','معرف العملية مستخدم لتعديل آخر.');return operation.data()!.result as {revision:number;disabled:boolean;displayName:string};}
    const old=profile.data()||{};if((old.adminRevision||0)!==input.expectedRevision)throw new HttpsError('failed-precondition','تغير الحساب. أعد تحميل بياناته قبل الحفظ.');
    if(patch.disabled===false&&identity.disabled)throw new HttpsError('failed-precondition','الحساب موقوف لدى موفر تسجيل الدخول. يجب تحرير ذلك الإيقاف أولًا.');
    const now=Date.now();const displayName=patch.displayName??old.displayName??identity.displayName??'';const disabled=patch.disabled??old.disabled??false;const revision=input.expectedRevision+1;
    tx.set(ref,{uid,displayName,...(patch.displayName!==undefined?{displayNameOverride:displayName}:{}),searchName:normalizeAccountSearch(displayName),email:identity.email||identity.providerData.find(provider=>provider.providerId==='google.com')?.email||old.email||null,searchEmail:normalizeAccountSearch(identity.email||identity.providerData.find(provider=>provider.providerId==='google.com')?.email||old.email||''),providers:identity.providerData.map(p=>p.providerId),disabled,adminRevision:revision,createdAt:old.createdAt||Timestamp.fromDate(new Date(identity.metadata.creationTime)),updatedAt:Timestamp.fromMillis(now)},{merge:true});
    if(disabled){if(session.exists)tx.update(session.ref,{revoked:true,secretHash:null,updatedAt:Timestamp.fromMillis(now)});tx.set(db.doc(`sessionSignals/${uid}`),{version:session.data()?.version||op,revoked:true,reason:'account-disabled',updatedAt:Timestamp.fromMillis(now)});}
    const result={revision,disabled,displayName};tx.create(opRef,{fingerprint,result,createdAt:now});
    tx.create(db.doc(`auditLogs/account-edit-${digest(actorUid)}-${op}`),{action:'account.updated',actorUid,targetUid:uid,previous:{disabled:!!old.disabled,displayName:old.displayName||identity.displayName||''},next:result,reason:note,createdAt:now});
    tx.create(db.doc(`accountActivity/${uid}/entries/admin-${digest(actorUid)}-${op}`),{kind:patch.disabled!==undefined?(disabled?'account.disabled':'account.enabled'):'account.profile.updated',actorUid,reason:note,createdAt:now});return result;
  });
}
export async function adjustAccountSubscription(actorUid:string,secret:unknown,input:SubscriptionAdjustment):Promise<ManagedSubscription>{
  accountUid(input.targetUid);gameId(input.gameId);operationId(input.operationId);const uid=input.targetUid;const id=input.gameId;const op=input.operationId;const note=reason(input.reason);
  if(!['grant','cancel'].includes(input.action)||!Number.isInteger(input.expectedRevision)||input.expectedRevision<0)throw new HttpsError('invalid-argument','عملية الاشتراك أو الإصدار غير صالح.');
  if(input.action==='grant'&&(input.durationDays!==null&&(!Number.isInteger(input.durationDays)||input.durationDays<1||input.durationDays>3650)||input.attempts!==null&&(!Number.isInteger(input.attempts)||input.attempts<1||input.attempts>1_000_000)||input.durationDays===null&&input.attempts===null))throw new HttpsError('invalid-argument','حدد مدة أو محاولات صالحة للمنحة.');
  await enforceRequestLimit(actorUid,secret,'subscription-edit',30);assertPermission(await getMyAccess(actorUid,secret),'subscriptions.manage');const identity=await authUser(uid);if(!identity)throw new HttpsError('not-found','حساب اللاعب غير موجود.');
  const fingerprint=digest(JSON.stringify({uid,id,action:input.action,expectedRevision:input.expectedRevision,durationDays:input.durationDays,attempts:input.attempts,reason:note}));
  return db.runTransaction(async tx=>{
    const access=await accessInTransaction(tx,actorUid,secret);assertPermission(access,'subscriptions.manage');const ref=subscriptionRef(uid,id);const opRef=db.doc(`subscriptionAdminOperations/${digest(actorUid)}-${op}`);
    const [profile,role,subscription,game,operation]=await tx.getAll(db.doc(`users/${uid}`),db.doc(`adminRoles/${uid}`),ref,db.doc(`games/${id}`),opRef);
    if(staffProtected(access,role.data()))throw new HttpsError('permission-denied','لا يمكنك تعديل اشتراكات هذا الحساب الإداري.');
    if(operation.exists){if(operation.data()!.fingerprint!==fingerprint)throw new HttpsError('already-exists','معرف العملية مستخدم لتعديل آخر.');return operation.data()!.result as ManagedSubscription;}
    const old=subscription.data() as SubscriptionRecord|undefined;if((old?.revision||0)!==input.expectedRevision)throw new HttpsError('failed-precondition','تغير رصيد الاشتراك. أعد تحميله قبل التعديل.');const now=Date.now();let next:SubscriptionRecord;
    if(input.action==='cancel'){if(!old)throw new HttpsError('failed-precondition','لا يوجد اشتراك لإلغائه.');next={...old,cancelled:true,grants:[],timeEndsAt:now,updatedAt:now,revision:(old.revision||0)+1};}
    else{if(identity.disabled||profile.data()?.disabled)throw new HttpsError('failed-precondition','لا تمنح اشتراكًا لحساب موقوف.');if(!game.exists||!runtimeRegistered(id,game.data()))throw new HttpsError('failed-precondition','اللعبة غير مسجلة في هذه النسخة.');try{next=addGrant(old,id,String(game.data()!.name||id),`admin-${op}`,input.durationDays,input.attempts,now);}catch(error){if(error instanceof Error&&['GRANT_LIMIT','DATE_LIMIT'].includes(error.message))throw new HttpsError('resource-exhausted','بلغ الاشتراك حد المنح أو المدة المسموح بها.');throw error;}}
    const result={...subscriptionView(next,now,game.data()?.enabled===true),revision:next.revision!};tx.set(ref,next);tx.create(opRef,{fingerprint,result,createdAt:now});
    tx.create(db.doc(`subscriptionEvents/admin-${digest(actorUid)}-${op}`),{action:input.action==='grant'?'subscription.admin.granted':'subscription.admin.cancelled',uid,actorUid,gameId:id,reason:note,durationDays:input.action==='grant'?input.durationDays:null,attempts:input.action==='grant'?input.attempts:null,createdAt:now});
    tx.create(db.doc(`auditLogs/subscription-admin-${digest(actorUid)}-${op}`),{action:input.action==='grant'?'subscription.admin.granted':'subscription.admin.cancelled',actorUid,targetUid:uid,gameId:id,reason:note,revision:next.revision,createdAt:now});
    tx.create(db.doc(`accountActivity/${uid}/entries/subscription-${digest(actorUid)}-${op}`),{kind:input.action==='grant'?'subscription.admin.granted':'subscription.admin.cancelled',actorUid,gameId:id,reason:note,createdAt:now});return result;
  });
}
async function authorizeRecords(tx:Transaction,actorUid:string,secret:unknown,targetUid:string,admin:boolean){if(admin){const access=await accessInTransaction(tx,actorUid,secret);assertPermission(access,'accounts.view');}else await validateSessionInTransaction(tx,actorUid,secret);return targetUid;}
export async function listAccountRecords(actorUid:string,secret:unknown,input:{targetUid?:unknown;kind?:unknown;cursor?:unknown}):Promise<AccountRecordPage>{
  const admin=input.targetUid!==undefined;const uid=admin?input.targetUid:actorUid;accountUid(uid);const kind=input.kind??'activity';if(!['subscriptions','activity','redemptions'].includes(String(kind)))throw new HttpsError('invalid-argument','نوع السجل غير صالح.');
  if(input.cursor!==undefined&&(typeof input.cursor!=='string'||!/^[A-Za-z0-9_-]{1,256}$/.test(input.cursor)))throw new HttpsError('invalid-argument','موضع السجل غير صالح.');const cursor=input.cursor as string|undefined;await accountRecord(actorUid);
  return db.runTransaction(async tx=>{
    await authorizeRecords(tx,actorUid,secret,uid,admin);
    let query:Query=kind==='subscriptions'?db.collection(`subscriptions/${uid}/games`).orderBy(FieldPath.documentId()):kind==='activity'?db.collection(`accountActivity/${uid}/entries`).orderBy('createdAt','desc').orderBy(FieldPath.documentId(),'desc'):db.collection('codeRedemptions').where('uid','==',uid).orderBy('createdAt','desc').orderBy(FieldPath.documentId(),'desc');
    if(cursor){const ref=kind==='subscriptions'?subscriptionRef(uid,cursor):kind==='activity'?db.doc(`accountActivity/${uid}/entries/${cursor}`):db.doc(`codeRedemptions/${cursor}`);const start=await tx.get(ref);if(!start.exists||kind==='redemptions'&&start.data()?.uid!==uid)throw new HttpsError('invalid-argument','موضع السجل غير صالح.');query=query.startAfter(start);}
    const records=await tx.get(query.limit(21));const page=records.docs.slice(0,20);const now=Date.now();
    if(kind==='subscriptions'){const games=page.length?await tx.getAll(...page.map(doc=>db.doc(`games/${doc.id}`))):[];return{kind:'subscriptions',items:page.map((doc,i)=>({...subscriptionView(doc.data() as SubscriptionRecord,now,games[i].data()?.enabled===true),revision:doc.data().revision||0})),nextCursor:records.size>20?page.at(-1)!.id:null};}
    const items:AccountActivity[]=page.map(doc=>{const data=doc.data();return{id:doc.id,kind:kind==='redemptions'?'code.redeemed':data.kind,createdAt:data.createdAt,actor:admin?(data.actorUid||data.uid||'system'):(data.actorUid===uid||data.uid===uid?'أنت':'الإدارة'),...(data.reason?{reason:data.reason}:{}),...(data.gameId?{gameId:data.gameId}:{}),...(data.batchId?{batchId:data.batchId}:{})};});
    return{kind:kind as 'activity'|'redemptions',items,nextCursor:records.size>20?page.at(-1)!.id:null};
  });
}
