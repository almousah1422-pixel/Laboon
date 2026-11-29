import {randomUUID} from 'node:crypto';
import {getFirestore,FieldPath,type DocumentData,type Transaction} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';
import {accountRecord} from './session-service';
import {accessInTransaction,assertPermission} from './permission-service';
import {enforceRequestLimit} from './request-limits';
import {digest,operationId,gameId,codeHash} from './subscription-service';
import {generateActivationCode} from './activation-code-format.js';
import {runtimeRegistered} from './game-registry-guard';
import {gameRegistry} from './generated/game-registry';
import type {AccessProfile} from '../../packages/shared-types/permissions.js' with {"resolution-mode":"import"};
import type {CodeBatchInput,BatchSummary,BatchDetails,CodeState,CodeChange,CodeExportInput,CodeExportResult} from '../../packages/shared-types/code-administration.js' with {"resolution-mode":"import"};
const db=getFirestore(),MAX_CODES=200;
const invalid=(message='بيانات الدفعة أو الكود غير صالحة.'):never=>{throw new HttpsError('invalid-argument',message);};
function id(value:unknown):asserts value is string{if(typeof value!=='string'||!/^[a-f0-9-]{36}$/.test(value))invalid();}
function hashId(value:unknown):asserts value is string{if(typeof value!=='string'||!/^[a-f0-9]{64}$/.test(value))invalid();}
const canBrowse=(access:AccessProfile)=>{if(access.role!=='super-admin'&&!access.permissions.some(p=>['codes.create','codes.export','codes.disable','reports.view'].includes(p)))throw new HttpsError('permission-denied','لا تملك صلاحية عرض دفعات الأكواد.');};
const state=(data:DocumentData,now:number):CodeState=>data.status==='unused'&&data.activationExpiresAt!==null&&data.activationExpiresAt<=now?'expired':data.status;
const rowsQuery=(batchId:string)=>db.collection('activationCodes').where('batchId','==',batchId).orderBy(FieldPath.documentId()).limit(MAX_CODES+1);
function summary(batchId:string,batch:DocumentData,codes:DocumentData[],now:number):BatchSummary{const count=(status:CodeState)=>codes.filter(c=>state(c,now)===status).length;const redeemed=count('redeemed');return{id:batchId,batchId,name:batch.name,gameIds:batch.gameIds,durationDays:batch.durationDays,attempts:batch.attempts,activationExpiresAt:batch.activationExpiresAt,count:batch.count,createdAt:batch.createdAt,createdBy:batch.createdBy,unused:count('unused'),redeemed,disabled:count('disabled'),expired:count('expired'),activationPercent:batch.count?Math.round(redeemed/batch.count*10000)/100:0,exportCount:batch.exportCount||0,lastExportedAt:batch.lastExportedAt||null};}
function validateBatch(input:CodeBatchInput){
 if(typeof input.name!=='string'||!input.name.trim()||input.name.length>100||!Array.isArray(input.gameIds)||input.gameIds.length<1||input.gameIds.length>10||new Set(input.gameIds).size!==input.gameIds.length)invalid();input.gameIds.forEach(gameId);if(input.gameIds.some(id=>!gameRegistry.some(game=>game.id===id)))invalid('اختر ألعابًا مسجلة في المشروع.');operationId(input.operationId);
 if(!Number.isInteger(input.count)||input.count<1||input.count>MAX_CODES)invalid('يمكن إنشاء 1 إلى 200 كود في الدفعة الواحدة.');
 if(input.durationDays!==null&&(!Number.isInteger(input.durationDays)||input.durationDays<1||input.durationDays>3650)||input.attempts!==null&&(!Number.isInteger(input.attempts)||input.attempts<1||input.attempts>1_000_000)||input.durationDays===null&&input.attempts===null)invalid('حدد مدة اشتراك أو عدد محاولات صالحًا.');
 if(input.activationExpiresAt!==null&&(!Number.isSafeInteger(input.activationExpiresAt)||input.activationExpiresAt<=Date.now()||input.activationExpiresAt>Date.now()+3650*86400000))invalid('انتهاء صلاحية التفعيل يجب أن يكون مستقبلًا وبحد أقصى عشر سنوات.');
 return{name:input.name.trim(),gameIds:[...input.gameIds].sort(),count:input.count,durationDays:input.durationDays,attempts:input.attempts,activationExpiresAt:input.activationExpiresAt};
}
export async function createCodeBatch(uid:string,secret:unknown,input:CodeBatchInput){
 const terms=validateBatch(input);await enforceRequestLimit(uid,secret,'batch-create',5);const fingerprint=digest(JSON.stringify(terms)),batchId=randomUUID();
 return db.runTransaction(async tx=>{assertPermission(await accessInTransaction(tx,uid,secret),'codes.create');const op=db.doc(`codeAdminOperations/create-${digest(uid)}-${input.operationId}`);const existing=await tx.get(op);if(existing.exists){if(existing.data()!.fingerprint!==fingerprint)throw new HttpsError('already-exists','معرف العملية مستخدم لدفعة أخرى.');return existing.data()!.result as {batchId:string};}const games=await tx.getAll(...terms.gameIds.map(game=>db.doc(`games/${game}`)));if(games.some(game=>!game.exists||!runtimeRegistered(game.id,game.data())))throw new HttpsError('failed-precondition','اختر ألعابًا مسجلة في هذه النسخة.');const now=Date.now();if(terms.activationExpiresAt!==null&&terms.activationExpiresAt<=now)invalid('انتهى موعد التفعيل قبل حفظ الدفعة.');
 const generated=new Set<string>();while(generated.size<terms.count)generated.add(generateActivationCode());const codes=[...generated].map(value=>({value,hash:codeHash(value)}));const known=await tx.getAll(...codes.map(code=>db.doc(`activationCodes/${code.hash}`)));if(known.some(doc=>doc.exists))throw new HttpsError('aborted','تعارض نادر في الأكواد، أعد المحاولة.');
 const batch={...terms,createdAt:now,createdBy:uid,searchName:terms.name.normalize('NFKC').toLowerCase(),exportCount:0};tx.create(db.doc(`codeBatches/${batchId}`),batch);
 for(const code of codes){tx.create(db.doc(`activationCodes/${code.hash}`),{batchId,gameIds:terms.gameIds,durationDays:terms.durationDays,attempts:terms.attempts,activationExpiresAt:terms.activationExpiresAt,status:'unused',delivery:'unassigned',revision:1,label:`${code.value.slice(0,2)}…${code.value.slice(-2)}`,createdAt:now,createdBy:uid});tx.create(db.doc(`codeSecrets/${code.hash}`),{value:code.value,batchId});}
 const result={batchId};tx.create(op,{fingerprint,result,createdAt:now});tx.create(db.doc(`auditLogs/code-create-${digest(uid)}-${input.operationId}`),{action:'codes.batch.created',actorUid:uid,batchId,count:terms.count,createdAt:now});return result;});
}
// Full code values are returned only to admins with codes.export permission.
// Reading/copying never changes code status or export counters.
export async function readCodeBatchValues(uid:string,secret:unknown,input:{batchId?:unknown}){
 id(input.batchId);const batchId=input.batchId;await enforceRequestLimit(uid,secret,'code-export',10);await accountRecord(uid);
 return db.runTransaction(async tx=>{
  assertPermission(await accessInTransaction(tx,uid,secret),'codes.export');
  const batch=await tx.get(db.doc(`codeBatches/${batchId}`));if(!batch.exists)throw new HttpsError('not-found','الدفعة غير موجودة.');
  const rows=await tx.get(rowsQuery(batchId));if(rows.size>MAX_CODES)throw new HttpsError('failed-precondition','الدفعة تتجاوز الحد المسموح لعرض الأكواد.');
  const secrets=rows.docs.length?await tx.getAll(...rows.docs.map(row=>db.doc(`codeSecrets/${row.id}`))):[];
  if(secrets.length!==rows.size||secrets.some(doc=>!doc.exists))throw new HttpsError('failed-precondition','بعض أكواد الدفعة غير متاحة.');
  const items=rows.docs.map((row,index)=>({id:row.id,value:secrets[index].data()!.value as string}));
  if(items.length!==batch.data()!.count)throw new HttpsError('failed-precondition','عدد الأكواد المحفوظة لا يطابق ملخص الدفعة.');
  tx.create(db.doc(`auditLogs/code-copy-${digest(uid)}-${randomUUID()}`),{action:'codes.copied',actorUid:uid,batchId,count:items.length,createdAt:Date.now()});
  return{items};
 });
}
// Return only game records that exist in Firestore and still map to a trusted,
// code-owned runtime definition. Marketing fields are deliberately irrelevant.
export async function listCodeGames(uid:string,secret:unknown){
 await accountRecord(uid);
 return db.runTransaction(async tx=>{
  assertPermission(await accessInTransaction(tx,uid,secret),'codes.create');
  const docs=gameRegistry.length?await tx.getAll(...gameRegistry.map(game=>db.doc(`games/${game.id}`))):[];
  const items=docs.flatMap((doc,index)=>{
   const data=doc.data();if(!doc.exists||!runtimeRegistered(doc.id,data))return[];
   const definition=gameRegistry[index]!;
   return[{id:doc.id,name:typeof data?.name==='string'&&data.name.trim()?data.name.trim():definition.defaultName,enabled:data?.enabled===true}];
  });
  return{items};
 });
}
export async function listCodeBatches(uid:string,secret:unknown,input:{search?:unknown;cursor?:unknown}){
 if(input.search!==undefined&&(typeof input.search!=='string'||input.search.length>100))invalid();if(input.cursor!==undefined)id(input.cursor);await accountRecord(uid);
 return db.runTransaction(async tx=>{canBrowse(await accessInTransaction(tx,uid,secret));const prefix=String(input.search||'').trim().normalize('NFKC').toLowerCase();let query=prefix?db.collection('codeBatches').orderBy('searchName').orderBy(FieldPath.documentId()).startAt(prefix).endAt(`${prefix}\uf8ff`):db.collection('codeBatches').orderBy('createdAt','desc').orderBy(FieldPath.documentId(),'desc');if(input.cursor){const start=await tx.get(db.doc(`codeBatches/${input.cursor}`));if(!start.exists)invalid();query=query.startAfter(start);}const results=await tx.get(query.limit(11)),page=results.docs.slice(0,10);const items:BatchSummary[]=[];const now=Date.now();for(const doc of page){const codes=await tx.get(rowsQuery(doc.id));items.push(summary(doc.id,doc.data(),codes.docs.map(code=>code.data()),now));}return{items,nextCursor:results.size>10?page.at(-1)!.id:null};});
}
export async function getCodeBatch(uid:string,secret:unknown,input:{batchId?:unknown;status?:unknown;cursor?:unknown;code?:unknown}):Promise<BatchDetails>{
 id(input.batchId);const batchId=input.batchId,status=input.status||'all';if(!['all','unused','redeemed','disabled','expired'].includes(String(status)))invalid();if(input.cursor!==undefined)hashId(input.cursor);const exact=input.code?codeHash(input.code):null;await accountRecord(uid);
 return db.runTransaction(async tx=>{canBrowse(await accessInTransaction(tx,uid,secret));const batch=await tx.get(db.doc(`codeBatches/${batchId}`));if(!batch.exists)throw new HttpsError('not-found','الدفعة غير موجودة.');const codes=await tx.get(rowsQuery(batchId)),now=Date.now();let filtered=codes.docs.filter(doc=>(status==='all'||state(doc.data(),now)===status)&&(!exact||doc.id===exact));if(input.cursor)filtered=filtered.filter(doc=>doc.id>String(input.cursor));const page=filtered.slice(0,20);return{batch:summary(batchId,batch.data()!,codes.docs.map(doc=>doc.data()),now),items:page.map(doc=>{const data=doc.data();return{id:doc.id,label:data.label||'كود محفوظ',status:state(data,now),delivery:data.delivery||'unassigned',revision:data.revision||0,redeemedAt:data.redeemedAt||null,exportCount:data.exportCount||0,lastExportedAt:data.lastExportedAt||null};}),nextCursor:filtered.length>20?page.at(-1)!.id:null};});
}
export async function changeActivationCode(uid:string,secret:unknown,input:CodeChange){
 hashId(input.codeId);operationId(input.operationId);if(!Number.isInteger(input.expectedRevision)||input.expectedRevision<0||!['disable','delivery'].includes(input.action)||typeof input.reason!=='string'||!input.reason.trim()||input.reason.length>300||input.action==='delivery'&&!['unassigned','sold','delivered'].includes(String(input.delivery)))invalid();await enforceRequestLimit(uid,secret,'code-edit',30);
 const fingerprint=digest(JSON.stringify({id:input.codeId,revision:input.expectedRevision,action:input.action,delivery:input.action==='delivery'?input.delivery:null,reason:input.reason.trim()}));
 return db.runTransaction(async tx=>{assertPermission(await accessInTransaction(tx,uid,secret),input.action==='disable'?'codes.disable':'codes.export');const ref=db.doc(`activationCodes/${input.codeId}`),op=db.doc(`codeAdminOperations/edit-${digest(uid)}-${input.operationId}`);const [code,operation]=await tx.getAll(ref,op);if(operation.exists){if(operation.data()!.fingerprint!==fingerprint)throw new HttpsError('already-exists','معرف العملية مستخدم لتعديل آخر.');return operation.data()!.result as {revision:number};}if(!code.exists)throw new HttpsError('not-found','الكود غير موجود.');const data=code.data()!;if((data.revision||0)!==input.expectedRevision)throw new HttpsError('failed-precondition','تغير الكود. أعد تحميل الدفعة.');if(input.action==='disable'&&data.status!=='unused')throw new HttpsError('failed-precondition','يمكن إيقاف كود غير مفعل فقط.');const now=Date.now(),result={revision:(data.revision||0)+1};tx.update(ref,{...result,...(input.action==='disable'?{status:'disabled'}:{delivery:input.delivery}),updatedAt:now});tx.create(op,{fingerprint,result,createdAt:now});tx.create(db.doc(`auditLogs/code-edit-${digest(uid)}-${input.operationId}`),{action:input.action==='disable'?'code.disabled':'code.delivery.updated',actorUid:uid,codeId:input.codeId,batchId:data.batchId,reason:input.reason.trim(),...(input.action==='delivery'?{delivery:input.delivery}:{}),createdAt:now});return result;});
}
// Export is one consistent snapshot. It records disclosure, never a sale/delivery.
export async function exportCodeBatch(uid:string,secret:unknown,input:CodeExportInput):Promise<CodeExportResult>{
 id(input.batchId);operationId(input.operationId);if(!['all','unused','report'].includes(input.kind))invalid();await enforceRequestLimit(uid,secret,'code-export',10);
 const snapshot=await db.runTransaction(async tx=>{
 const access=await accessInTransaction(tx,uid,secret);assertPermission(access,'codes.export');if(input.kind==='report')assertPermission(access,'reports.view');const batch=await tx.get(db.doc(`codeBatches/${input.batchId}`));if(!batch.exists)throw new HttpsError('not-found','الدفعة غير موجودة.');const docs=await tx.get(rowsQuery(input.batchId)),now=Date.now();const selected=docs.docs.filter(doc=>input.kind!=='unused'||state(doc.data(),now)==='unused');
 const secrets=input.kind!=='report'&&selected.length?await tx.getAll(...selected.map(doc=>db.doc(`codeSecrets/${doc.id}`))):[];
 if(input.kind!=='report'&&secrets.some(doc=>!doc.exists))throw new HttpsError('failed-precondition','بعض الأكواد غير متاحة للتصدير. تواصل مع المسؤول.');
 const op=db.doc(`codeExportOperations/${digest(uid)}-${input.operationId}`),previous=await tx.get(op);if(previous.exists)throw new HttpsError('already-exists','سُجل طلب التصدير سابقًا. اطلب تصديرًا جديدًا إن لم ينزل الملف.');
 const rows=selected.map((doc,i)=>({id:doc.id,...doc.data(),status:state(doc.data(),now),...(input.kind!=='report'?{value:secrets[i].data()!.value}:{})}));
 tx.create(op,{batchId:input.batchId,kind:input.kind,count:rows.length,createdAt:now});tx.update(batch.ref,{exportCount:(batch.data()!.exportCount||0)+1,lastExportedAt:now});for(const doc of selected)tx.update(doc.ref,{exportCount:(doc.data().exportCount||0)+1,lastExportedAt:now});tx.create(db.doc(`auditLogs/code-export-${digest(uid)}-${input.operationId}`),{action:'codes.exported',actorUid:uid,batchId:input.batchId,kind:input.kind,count:rows.length,createdAt:now});return{batch:batch.data()!,rows,now};
 });
 const ExcelJS=await import('exceljs');const book=new ExcelJS.default.Workbook();book.creator='لعبون';book.created=new Date(snapshot.now);const sheet=book.addWorksheet(input.kind==='report'?'تقرير إداري':'أكواد الاشتراك',{views:[{state:'frozen',ySplit:1,rightToLeft:true}]});
 const saleHeaders=['كود التفعيل','اسم الدفعة','الألعاب','مدة الاشتراك بالأيام','المحاولات','انتهاء صلاحية التفعيل','حالة الكود'];const reportHeaders=['معرف الكود','اسم الدفعة','حالة الكود','حالة التسليم','معرف حساب التفعيل','تاريخ التفعيل','مرات التصدير','آخر تصدير'];sheet.addRow(input.kind==='report'?reportHeaders:saleHeaders);
 const statusLabels:Record<string,string>={unused:'غير مفعل',redeemed:'مفعل',disabled:'موقوف',expired:'منتهي التفعيل'},deliveryLabels:Record<string,string>={unassigned:'غير معين',sold:'مباع',delivered:'مسلم'};const date=(n:unknown)=>typeof n==='number'?new Date(n).toISOString():'';
 for(const row of snapshot.rows as any[])sheet.addRow(input.kind==='report'?[row.id,snapshot.batch.name,statusLabels[row.status],deliveryLabels[row.delivery||'unassigned'],row.redeemedBy||'',date(row.redeemedAt),row.exportCount||0,date(row.lastExportedAt)]:[row.value,snapshot.batch.name,snapshot.batch.gameIds.join('، '),snapshot.batch.durationDays??'بلا مدة',snapshot.batch.attempts??'غير محدودة',date(snapshot.batch.activationExpiresAt),statusLabels[row.status]]);
 sheet.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};sheet.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF123B3A'}};sheet.getRow(1).height=28;sheet.columns.forEach((col,index)=>{col.width=index===0?48:28;col.alignment={vertical:'middle',horizontal:'right',wrapText:true};});sheet.autoFilter={from:{row:1,column:1},to:{row:Math.max(1,sheet.rowCount),column:sheet.columnCount}};const buffer=await book.xlsx.writeBuffer();return{filename:`laboon-${input.batchId}-${input.kind}.xlsx`,mime:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',base64:Buffer.from(buffer).toString('base64'),rowCount:snapshot.rows.length,exportedAt:snapshot.now};
}

