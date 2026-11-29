import test from 'node:test';
import assert from 'node:assert/strict';
import {roomInvitationUrl} from '../packages/games/secret-hitler/src/invitation-url.mjs';
import {SUBSCRIPTION_GRACE_MS,isVisibleSubscription,nextLocalSubscriptionChange,statusAt} from '../apps/web/src/pages/my-games-policy.mjs';

const origin='https://laboon-3f859.web.app';
const expiry=1_800_000_000_000;
const item=(overrides={})=>({gameId:'game-a',gameName:'لعبة اختبار',startedAt:expiry-1000,endsAt:expiry,nextChangeAt:null,remainingAttempts:0,unlimited:false,status:'expired',...overrides});

test('room QR invitation points directly to the game room route',()=>{
  const url=new URL(roomInvitationUrl('ab23cd',origin));
  assert.equal(url.origin,origin);
  assert.equal(url.pathname,'/play/secret-hitler');
  assert.equal(url.searchParams.get('room'),'AB23CD');
});

test('expired game remains visible until the exact 168-hour boundary',()=>{
  const game=item();
  assert.equal(SUBSCRIPTION_GRACE_MS,168*60*60*1000);
  assert.equal(isVisibleSubscription(game,expiry+SUBSCRIPTION_GRACE_MS-1),true);
  assert.equal(isVisibleSubscription(game,expiry+SUBSCRIPTION_GRACE_MS),false);
});

test('active renewals remain visible and expired time does not grant play access',()=>{
  const renewed=item({status:'active',endsAt:expiry+30*24*60*60*1000,remainingAttempts:2});
  assert.equal(statusAt(renewed,expiry+SUBSCRIPTION_GRACE_MS), 'active');
  assert.equal(isVisibleSubscription(renewed,expiry+SUBSCRIPTION_GRACE_MS),true);
  assert.equal(statusAt(item({status:'active'}),expiry), 'expired');
});

test('paused or exhausted subscriptions age from their own end date',()=>{
  const exhausted=item({status:'exhausted'});
  const paused=item({status:'paused'});
  assert.equal(statusAt(exhausted,expiry), 'expired');
  assert.equal(statusAt(paused,expiry), 'expired');
  assert.equal(nextLocalSubscriptionChange([exhausted],expiry-1000),expiry);
  assert.equal(isVisibleSubscription(paused,expiry+SUBSCRIPTION_GRACE_MS),false);
});

test('a cancelled subscription is not reclassified as expired',()=>{
  const cancelled=item({status:'cancelled'});
  assert.equal(statusAt(cancelled,expiry+SUBSCRIPTION_GRACE_MS+1),'cancelled');
  assert.equal(isVisibleSubscription(cancelled,expiry+SUBSCRIPTION_GRACE_MS+1),true);
});
