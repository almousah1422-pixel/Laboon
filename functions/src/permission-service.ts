import {createHash} from 'node:crypto';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore,Timestamp,type Transaction,type DocumentData} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';
import {accountRecord,validateSessionInTransaction} from './session-service';
import type {AccessProfile,Permission,AdminRoleInput} from '../../packages/shared-types/permissions.js' with {"resolution-mode":"import"};
const db=getFirestore();
export const ALL_PERMISSIONS:readonly Permission[]=['accounts.view','accounts.edit','subscriptions.manage','site.manage','games.view','games.manage','codes.create','codes.export','codes.disable','reports.view'];
const player=():AccessProfile=>({role:'player',permissions:[],gameIds:[],revision:0});
function accessFrom(data:DocumentData|undefined):AccessProfile{
  if(!data?.active||!['admin','super-admin'].includes(data.role))return player();
  if(data.role==='super-admin')return{role:'super-admin',permissions:[...ALL_PERMISSIONS],gameIds:[],revision:data.revision||0};
  return{role:'admin',permissions:(Array.isArray(data.permissions)?data.permissions:[]).filter((p:Permission)=>ALL_PERMISSIONS.includes(p)),gameIds:Array.isArray(data.gameIds)?data.gameIds:[],revision:data.revision||0};
}
export async function accessInTransaction(tx:Transaction,uid:string,secret:unknown):Promise<AccessProfile>{
  await validateSessionInTransaction(tx,uid,secret);
  return accessFrom((await tx.get(db.doc(`adminRoles/${uid}`))).data());
}
export async function getMyAccess(uid:string,secret:unknown){
  await accountRecord(uid);
  return db.runTransaction(tx=>accessInTransaction(tx,uid,secret));
}
export function assertPermission(access:AccessProfile,permission:Permission,gameId?:string){
  if(!ALL_PERMISSIONS.includes(permission))throw new HttpsError('invalid-argument','صلاحية غير معروفة.');
  if(permission==='games.manage'&&!gameId)throw new HttpsError('invalid-argument','حدد اللعبة المطلوبة.');
  if(access.role==='super-admin')return;
  if(access.role!=='admin'||!access.permissions.includes(permission))throw new HttpsError('permission-denied','لا تملك صلاحية هذه العملية.');
  if(permission==='games.manage'&&!access.gameIds.includes(gameId!))throw new HttpsError('permission-denied','إدارة هذه اللعبة غير مصرح بها.');
}
// Call accountRecord(uid) before the transaction, then use this helper inside it
// before domain writes. It rechecks the application session and canonical role.
export async function requirePermissionInTransaction(tx:Transaction,uid:string,secret:unknown,permission:Permission,gameId?:string){
  const access=await accessInTransaction(tx,uid,secret);assertPermission(access,permission,gameId);return access;
}
function validateUid(uid:unknown):asserts uid is string{
  if(typeof uid!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(uid))throw new HttpsError('invalid-argument','حدد UID صالحًا للحساب، لا البريد الإلكتروني.');
}
function validateInput(value:unknown):AdminRoleInput{
  const input=value as Partial<AdminRoleInput>&{role?:unknown};
  if(!input||typeof input!=='object')throw new HttpsError('invalid-argument','بيانات غير صالحة.');
  validateUid(input.targetUid);
  if(input.role!==undefined&&input.role!=='admin')throw new HttpsError('invalid-argument','هذه العملية تدير الإداريين فقط.');
  if(typeof input.active!=='boolean'||!Number.isInteger(input.expectedRevision)||input.expectedRevision! < 0)throw new HttpsError('invalid-argument','حالة أو إصدار غير صالح.');
  if(typeof input.operationId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(input.operationId))throw new HttpsError('invalid-argument','معرف العملية غير صالح.');
  if(!Array.isArray(input.permissions)||input.permissions.length>ALL_PERMISSIONS.length||input.permissions.some(p=>!ALL_PERMISSIONS.includes(p)))throw new HttpsError('invalid-argument','قائمة صلاحيات غير صالحة.');
  if(!Array.isArray(input.gameIds)||input.gameIds.length>50||input.gameIds.some(id=>typeof id!=='string'||!/^[a-z0-9][a-z0-9-]{0,63}$/.test(id)))throw new HttpsError('invalid-argument','قائمة ألعاب غير صالحة.');
  const permissions=[...new Set(input.permissions)].sort();const gameIds=[...new Set(input.gameIds)].sort();
  if(input.active&&permissions.includes('games.manage')&&gameIds.length===0)throw new HttpsError('invalid-argument','حدد الألعاب التي يديرها الإداري.');
  return{targetUid:input.targetUid,active:input.active,expectedRevision:input.expectedRevision!,operationId:input.operationId,permissions:input.active?permissions:[],gameIds:input.active?gameIds:[]};
}
export async function setAdminRole(actorUid:string,secret:unknown,value:unknown){
  const input=validateInput(value);
  if((await getMyAccess(actorUid,secret)).role!=='super-admin')throw new HttpsError('permission-denied','إدارة صلاحيات الإداريين للمدير الرئيسي فقط.');
  if(input.targetUid===actorUid)throw new HttpsError('failed-precondition','لا تعدل صلاحياتك بهذه العملية.');
  const target=await getAuth().getUser(input.targetUid);
  if(input.active&&target.disabled)throw new HttpsError('failed-precondition','الحساب المستهدف موقوف.');
  const fingerprint=createHash('sha256').update(JSON.stringify(input)).digest('hex');
  return db.runTransaction(async tx=>{
    const access=await accessInTransaction(tx,actorUid,secret);
    if(access.role!=='super-admin')throw new HttpsError('permission-denied','تغيّرت صلاحيات المنفذ.');
    const ref=db.doc(`adminRoles/${input.targetUid}`);
    const opRef=db.doc(`adminRoleOperations/${actorUid}-${input.operationId}`);
    const [current,operation,...games]=await Promise.all([tx.get(ref),tx.get(opRef),...input.gameIds.map(id=>tx.get(db.doc(`games/${id}`)))]);
    if(operation.exists){if(operation.data()?.fingerprint!==fingerprint)throw new HttpsError('already-exists','معرف العملية مستخدم لطلب آخر.');return operation.data()!.result as {revision:number;targetUid:string;active:boolean};}
    const previous=current.data();
    if(previous?.role==='super-admin')throw new HttpsError('failed-precondition','لا يمكن تغيير المدير الرئيسي بهذه العملية.');
    if((previous?.revision||0)!==input.expectedRevision)throw new HttpsError('failed-precondition','تغيرت الصلاحيات؛ حدّث بيانات الحساب قبل التعديل.');
    if(games.some(game=>!game.exists))throw new HttpsError('invalid-argument','تتضمن القائمة لعبة غير مسجلة.');
    const revision=input.expectedRevision+1;
    const now=Timestamp.now();
    const result={revision,targetUid:input.targetUid,active:input.active};
    tx.set(ref,{role:'admin',active:input.active,permissions:input.permissions,gameIds:input.gameIds,revision,updatedBy:actorUid,createdAt:previous?.createdAt||now,updatedAt:now});
    tx.create(opRef,{fingerprint,result,actorUid,createdAt:now});
    tx.create(db.doc(`accountActivity/${input.targetUid}/entries/role-${actorUid}-${input.operationId}`),{kind:input.active?'admin.permissions.set':'admin.permissions.revoked',actorUid,createdAt:now.toMillis()});
    tx.create(db.doc(`auditLogs/role-${actorUid}-${input.operationId}`),{action:input.active?'admin.permissions.set':'admin.permissions.revoked',actorUid,targetUid:input.targetUid,previous:{permissions:previous?.permissions||[],gameIds:previous?.gameIds||[],active:previous?.active||false},next:{permissions:input.permissions,gameIds:input.gameIds,active:input.active},createdAt:now});
    return result;
  });
}
// Privileged local/ADC script ONLY. This function is deliberately not an HTTP export.
export async function bootstrapSuperAdmin(uid:string){
  validateUid(uid);await accountRecord(uid);
  return db.runTransaction(async tx=>{
    const marker=db.doc('platformState/adminBootstrap');const ref=db.doc(`adminRoles/${uid}`);
    const [existing,role,profile]=await Promise.all([tx.get(marker),tx.get(ref),tx.get(db.doc(`users/${uid}`))]);
    if(profile.data()?.disabled)throw new HttpsError('permission-denied','الحساب موقوف.');
    if(existing.exists){
      if(existing.data()?.uid===uid&&role.data()?.role==='super-admin'&&role.data()?.active)return{uid,alreadyConfigured:true};
      throw new HttpsError('already-exists','تمت تهيئة المدير الرئيسي مسبقًا.');
    }
    const now=Timestamp.now();
    tx.create(marker,{uid,createdAt:now});
    tx.set(ref,{role:'super-admin',active:true,permissions:[...ALL_PERMISSIONS],gameIds:[],revision:1,createdAt:now,updatedAt:now,updatedBy:'privileged-bootstrap'});
    tx.create(db.doc('auditLogs/initial-super-admin'),{action:'admin.initial.bootstrap',targetUid:uid,actorUid:'privileged-bootstrap',createdAt:now});
    return{uid,alreadyConfigured:false};
  });
}
