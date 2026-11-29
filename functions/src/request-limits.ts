import {getFirestore,Timestamp} from 'firebase-admin/firestore';
import {createHash} from 'node:crypto';
import {HttpsError} from 'firebase-functions/v2/https';
import {accountRecord,validateSessionInTransaction} from './session-service';
const db=getFirestore();
// Commit independently so rejected operations still consume their budget.
export async function enforceRequestLimit(uid:string,secret:unknown,scope:'code'|'session-create'|'room-join'|'session-change'|'game-edit'|'account-edit'|'subscription-edit'|'site-edit'|'site-image-upload'|'site-image-delete'|'game-cover-upload'|'game-cover-delete'|'batch-create'|'code-edit'|'code-export',limit:number){
  await accountRecord(uid);
  await db.runTransaction(async tx=>{
    await validateSessionInTransaction(tx,uid,secret);
    const ref=db.doc(`rateLimits/${scope}-${createHash('sha256').update(uid).digest('hex')}`);const existing=(await tx.get(ref)).data();const now=Date.now();
    const inWindow=existing?.startedAt>now-60_000;const count=inWindow?existing!.count+1:1;
    if(count>limit)throw new HttpsError('resource-exhausted','طلبات كثيرة. حاول بعد دقيقة.');
    tx.set(ref,{startedAt:inWindow?existing!.startedAt:now,count,expiresAt:Timestamp.fromMillis(now+120_000)});
  });
}


