import type {AttemptGrant,SubscriptionRecord,SubscriptionView} from '../../packages/shared-types/subscriptions.js' with {"resolution-mode":"import"};
export const DAY_MS=86_400_000;
export const MAX_ACTIVE_GRANTS=200;
export const usableGrant=(grant:AttemptGrant,now:number)=>grant.startedAt<=now&&(grant.expiresAt===null||grant.expiresAt>now)&&(grant.remaining===null||grant.remaining>0);
export function subscriptionView(record:SubscriptionRecord,now:number,enabled=true):SubscriptionView{
  const usable=record.cancelled?[]:record.grants.filter(g=>usableGrant(g,now));
  const permanent=usable.some(g=>g.expiresAt===null);
  const endsAt=permanent?null:usable.length?Math.max(...usable.map(g=>g.expiresAt!)):record.timeEndsAt;
  const exhausted=(record.timeEndsAt!==null&&record.timeEndsAt>now)||record.grants.some(g=>g.expiresAt===null);
  const deadlines=usable.flatMap(g=>g.expiresAt===null?[]:[g.expiresAt]);
  return{gameId:record.gameId,gameName:record.gameName,startedAt:record.firstActivatedAt,endsAt,nextChangeAt:deadlines.length?Math.min(...deadlines):null,remainingAttempts:usable.reduce((sum,g)=>sum+(g.remaining??0),0),unlimited:usable.some(g=>g.remaining===null),status:record.cancelled?'cancelled':!enabled?'paused':usable.length?'active':exhausted?'exhausted':'expired'};
}
export function addGrant(previous:SubscriptionRecord|undefined,gameId:string,gameName:string,id:string,durationDays:number|null,attempts:number|null,now:number):SubscriptionRecord{
  const grants=(previous?.cancelled?[]:previous?.grants||[]).filter(g=>usableGrant(g,now));
  if(grants.length>=MAX_ACTIVE_GRANTS)throw new Error('GRANT_LIMIT');
  const expiresAt=durationDays===null?null:Math.max(now,previous?.cancelled?0:previous?.timeEndsAt||0)+durationDays*DAY_MS;
  if(expiresAt!==null&&(!Number.isSafeInteger(expiresAt)||expiresAt>253_402_300_799_000))throw new Error('DATE_LIMIT');
  return{gameId,gameName,firstActivatedAt:previous?.firstActivatedAt??now,updatedAt:now,timeEndsAt:expiresAt===null?(previous?.timeEndsAt??null):expiresAt,grants:[...grants,{id,startedAt:now,expiresAt,remaining:attempts}],revision:(previous?.revision||0)+1};
}
export function consumeGrant(record:SubscriptionRecord,now:number){
  if(record.cancelled)throw new Error('NO_ENTITLEMENT');
  const grants=record.grants.filter(g=>usableGrant(g,now)).map(g=>({...g}));
  // Unlimited access first; preserve finite credits. Otherwise spend earliest expiry.
  const grant=grants.find(g=>g.remaining===null)||[...grants].sort((a,b)=>(a.expiresAt??Infinity)-(b.expiresAt??Infinity)||a.startedAt-b.startedAt||a.id.localeCompare(b.id))[0];
  if(!grant)throw new Error('NO_ENTITLEMENT');
  const consumed=grant.remaining===null?0:1;
  if(grant.remaining!==null)grant.remaining--;
  return{record:{...record,updatedAt:now,grants,revision:(record.revision||0)+1},grantId:grant.id,consumed};
}
