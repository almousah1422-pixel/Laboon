import { createHash, timingSafeEqual } from 'node:crypto';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp, type Transaction } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';

if (!getApps().some(app=>app.name==='[DEFAULT]')) initializeApp();
const db = getFirestore();
export const normalizeAccountSearch=(value:string)=>value.normalize('NFKC').toLowerCase().replace(/[\u064b-\u065f\u0670\u0640]/g,'').trim();
const SESSION_TTL = 14 * 24 * 60 * 60 * 1000;
const hash = (secret: string) => createHash('sha256').update(secret).digest('hex');
function validateSecret(secret: unknown): asserts secret is string {
  if (typeof secret !== 'string' || !/^[a-f0-9]{64}$/.test(secret)) throw new HttpsError('invalid-argument', 'بيانات الجلسة غير صالحة.');
}
function sameHash(a: unknown, b: string) {
  return typeof a === 'string' && /^[a-f0-9]{64}$/.test(a) && timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}
export async function accountRecord(uid: string) {
  const user = await getAuth().getUser(uid);
  if (user.disabled) throw new HttpsError('permission-denied', 'الحساب موقوف.');
  return user;
}
export async function startSession(uid: string, authTime: number, input: { secret?: unknown; operationId?: unknown }) {
  validateSecret(input.secret);
  if (typeof input.operationId !== 'string' || !/^[a-f0-9-]{36}$/.test(input.operationId)) throw new HttpsError('invalid-argument', 'معرّف العملية غير صالح.');
  if (!Number.isFinite(authTime) || Date.now()/1000-authTime > 300 || authTime > Date.now()/1000+30) throw new HttpsError('unauthenticated', 'أعد تسجيل الدخول قبل اعتماد جهاز جديد.');
  const user = await accountRecord(uid);
  const digest = hash(input.secret);
  const operationId = input.operationId;
  const sessionRef = db.doc(`accountSessions/${uid}`);
  const userRef = db.doc(`users/${uid}`);
  return db.runTransaction(async tx => {
    const [session, profile] = await Promise.all([tx.get(sessionRef), tx.get(userRef)]);
    const previous = session.data();
    const data = profile.data();
    if (data?.disabled) throw new HttpsError('permission-denied', 'الحساب موقوف.');
    if (previous?.version === operationId) {
      if (!sameHash(previous.secretHash, digest) || previous.revoked || previous.expiresAt.toMillis() <= Date.now()) throw new HttpsError('unauthenticated', 'الجلسة غير صالحة.');
      return { version: operationId, expiresAt: previous.expiresAt.toMillis() };
    }
    const now = Date.now();
    const inWindow = previous?.windowStartedAt?.toMillis() > now-60000;
    const count = inWindow ? (previous?.windowCount || 0)+1 : 1;
    if (count > 8) throw new HttpsError('resource-exhausted', 'طلبات دخول كثيرة. حاول بعد دقيقة.');
    const expiresAt = Timestamp.fromMillis(now+SESSION_TTL);
    tx.set(sessionRef, { secretHash:digest, version:operationId, revoked:false, expiresAt, updatedAt:Timestamp.fromMillis(now), windowStartedAt:inWindow?previous!.windowStartedAt:Timestamp.fromMillis(now), windowCount:count });
    tx.set(db.doc(`sessionSignals/${uid}`), {version:operationId,revoked:false,updatedAt:Timestamp.fromMillis(now)});
    // Persist first-login Apple name/email only when present. Never merge UIDs by email.
    const displayName=data?.displayNameOverride??(user.displayName || data?.displayName || '');
    const email=user.email || user.providerData.find(provider=>provider.providerId==='google.com')?.email || data?.email || null;
    tx.set(userRef, { uid, displayName,searchName:normalizeAccountSearch(displayName),email,searchEmail:normalizeAccountSearch(email||''),emailVerified:user.emailVerified, providers:user.providerData.map(p=>p.providerId), disabled:false, createdAt:data?.createdAt || Timestamp.fromDate(new Date(user.metadata.creationTime)), updatedAt:Timestamp.fromMillis(now) }, {merge:true});
    tx.create(db.doc(`auditLogs/session-${uid}-${operationId}`), {action:'account.session.started',actorUid:uid,createdAt:Timestamp.fromMillis(now)});
    tx.create(db.doc(`accountActivity/${uid}/entries/session-${operationId}`),{kind:'account.session.started',actorUid:uid,createdAt:now});
    return {version:operationId,expiresAt:expiresAt.toMillis()};
  });
}

// For mutations, call within the SAME transaction as the protected write.
function validatedSession(data:FirebaseFirestore.DocumentData|undefined,user:FirebaseFirestore.DocumentData|undefined,digest:string){
  if (!data || data.revoked || !sameHash(data.secretHash,digest) || data.expiresAt.toMillis()<=Date.now()) throw new HttpsError('unauthenticated','انتهت جلستك أو سُجّل الدخول من جهاز آخر.');
  if (user?.disabled) throw new HttpsError('permission-denied','الحساب موقوف.');
  return {version:data.version as string,expiresAt:data.expiresAt.toMillis() as number,savedName:user?.displayName || ''};
}
export async function validateSessionInTransaction(tx: Transaction, uid: string, secret: unknown) {
  validateSecret(secret);
  const [session,user]=await tx.getAll(db.doc('accountSessions/'+uid),db.doc('users/'+uid));
  return validatedSession(session.data(),user.data(),hash(secret));
}
// Every protected operation must call this on the server. UI/storage are not authority.
export async function requireSession(uid: string, secret: unknown) {
  const identity=await accountRecord(uid);
  return db.runTransaction(async tx => {
    return {...await validateSessionInTransaction(tx,uid,secret),identity};
  });
}
export async function readAccount(uid: string, secret: unknown) {
  const record=await accountRecord(uid);
  return db.runTransaction(async tx=>{
    const session=await validateSessionInTransaction(tx,uid,secret);const saved=(await tx.get(db.doc(`users/${uid}`))).data()||{};
    const displayName=saved.displayNameOverride??(record.displayName || session.savedName);const email=record.email || record.providerData.find(provider=>provider.providerId==='google.com')?.email || saved.email || null;const providers=record.providerData.map(p=>p.providerId);
    const sync={displayName,email,searchName:normalizeAccountSearch(displayName),searchEmail:normalizeAccountSearch(email||''),providers,emailVerified:record.emailVerified};
    if(Object.entries(sync).some(([key,value])=>JSON.stringify(saved[key])!==JSON.stringify(value)))tx.set(db.doc(`users/${uid}`),sync,{merge:true});
    return{uid,displayName,email,emailVerified:record.emailVerified,providers,createdAt:record.metadata.creationTime,sessionExpiresAt:session.expiresAt};
  });
}
export async function endSession(uid: string, secret: unknown) {
  validateSecret(secret);
  const digest=hash(secret);
  await db.runTransaction(async tx=>{
    const ref=db.doc(`accountSessions/${uid}`);
    const snap=await tx.get(ref);
    const data=snap.data();
    if (!data || !sameHash(data.secretHash,digest)) throw new HttpsError('unauthenticated','هذه الجلسة لم تعد فعالة.');
    tx.update(ref,{revoked:true,secretHash:null,updatedAt:Timestamp.now()});
    tx.set(db.doc(`sessionSignals/${uid}`),{version:data.version,revoked:true,updatedAt:Timestamp.now()});
    tx.set(db.doc(`auditLogs/logout-${uid}-${data.version}`),{action:'account.session.ended',actorUid:uid,createdAt:Timestamp.now()});
    tx.set(db.doc(`accountActivity/${uid}/entries/logout-${data.version}`),{kind:'account.session.ended',actorUid:uid,createdAt:Date.now()});
  });
  return {ended:true};
}

export async function validatePlayerSessionInTransaction(tx:Transaction,uid:string,secret:unknown){
  validateSecret(secret);
  const [session,user,role]=await tx.getAll(db.doc('accountSessions/'+uid),db.doc('users/'+uid),db.doc('adminRoles/'+uid));
  const identity=validatedSession(session.data(),user.data(),hash(secret));
  if(role.data()?.active&&role.data()?.role==='super-admin')throw new HttpsError('permission-denied','حساب المدير الرئيسي مخصص للإدارة. استخدم حساب لاعب مستقل للعب وتفعيل الأكواد.');
  return identity;
}
