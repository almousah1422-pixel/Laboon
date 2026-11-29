import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
// Compile the pure policy in-process: tests work from a clean source archive,
// without checked-in lib output or child processes.
const source=readFileSync(new URL('../functions/src/entitlement-policy.ts',import.meta.url),'utf8');
const output=stripTypeScriptTypes(source);
const {addGrant,subscriptionView,consumeGrant,DAY_MS,MAX_ACTIVE_GRANTS}=await import(`data:text/javascript;base64,${Buffer.from(output).toString('base64')}`);
const now=1_800_000_000_000;
const grant=(old,id,days,attempts,time=now)=>addGrant(old,'fixture','اختبار',id,days,attempts,time);

test('cancelled ledgers reject consumption; new grants start fresh with a new revision',()=>{
  const original=grant(undefined,'old',30,8);const cancelled={...original,cancelled:true,timeEndsAt:now,revision:2};
  assert.equal(subscriptionView(cancelled,now).status,'cancelled');assert.equal(subscriptionView(cancelled,now).remainingAttempts,0);assert.throws(()=>consumeGrant(cancelled,now),/NO_ENTITLEMENT/);
  const fresh=grant(cancelled,'new',1,2);assert.equal(fresh.revision,3);assert.equal(fresh.timeEndsAt,now+DAY_MS);assert.equal(subscriptionView(fresh,now).remainingAttempts,2);assert.equal(fresh.cancelled,undefined);
});
test('time starts at activation, extends unexpired time and restarts after expiry',()=>{
  const first=grant(undefined,'a',30,null);assert.equal(first.timeEndsAt,now+30*DAY_MS);
  const next=grant(first,'b',5,null,now+10*DAY_MS);assert.equal(next.timeEndsAt,now+35*DAY_MS);
  const expired=grant(first,'c',5,null,now+31*DAY_MS);assert.equal(expired.timeEndsAt,now+36*DAY_MS);
});
test('limited credits add independently and expired temporary credits never become permanent',()=>{
  const first=grant(undefined,'timed',1,3);const second=grant(first,'permanent',null,2);
  assert.equal(subscriptionView(second,now).remainingAttempts,5);
  const later=subscriptionView(second,now+DAY_MS);assert.equal(later.remainingAttempts,2);assert.equal(later.endsAt,null);
  const extended=grant(first,'extension',1,1,now+1000);
  assert.equal(subscriptionView(extended,now+DAY_MS).remainingAttempts,1);
  assert.equal(extended.grants[0].expiresAt,now+DAY_MS);
});
test('earliest expiring credits are consumed before permanent credits without mutating input',()=>{
  const record=grant(grant(undefined,'permanent',null,2),'temporary',1,2);
  const debit=consumeGrant(record,now);assert.equal(debit.grantId,'temporary');assert.equal(debit.consumed,1);
  assert.equal(subscriptionView(debit.record,now).remainingAttempts,3);assert.equal(subscriptionView(record,now).remainingAttempts,4);
});
test('unlimited windows preserve finite credits and end exactly at their expiry',()=>{
  const record=grant(grant(undefined,'finite',null,2),'unlimited',1,null);
  const debit=consumeGrant(record,now);assert.equal(debit.consumed,0);assert.equal(subscriptionView(debit.record,now).remainingAttempts,2);
  assert.equal(subscriptionView(record,now+DAY_MS).unlimited,false);
  assert.equal(consumeGrant(record,now+DAY_MS).grantId,'finite');
});
test('exhaustion, exact expiry and disabled game are distinct states',()=>{
  const record=grant(undefined,'timed',1,1);const exhausted=consumeGrant(record,now).record;
  assert.equal(subscriptionView(exhausted,now).status,'exhausted');assert.equal(subscriptionView(record,now+DAY_MS).status,'expired');
  assert.equal(subscriptionView(record,now,false).status,'paused');assert.throws(()=>consumeGrant(exhausted,now),/NO_ENTITLEMENT/);
});
test('active ledger is bounded while expired grants are removed on the next grant',()=>{
  let record;for(let i=0;i<MAX_ACTIVE_GRANTS;i++)record=grant(record,String(i),1,1);
  assert.throws(()=>grant(record,'overflow',1,1),/GRANT_LIMIT/);
  assert.equal(grant(record,'after-expiry',1,1,record.timeEndsAt+1).grants.length,1);
});
