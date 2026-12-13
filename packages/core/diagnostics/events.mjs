// Closed schemas only. No messages, stacks, URLs, identities, or request bodies.
export const RELEASE='connection-recovery-2026-12-13.3';
const events=new Set(['installed','online','offline','offline-navigation','visible','hidden','runtime-error','unhandled-rejection','render-error','listener-start','listener-error','listener-live','poll-start','poll-ok','poll-error','listener-probe','sync-stop','retry-click','api-error','session-pending','session-live','session-revoked','access-pending','access-live','lease-ok','lease-wake','lease-restored','lease-error']);
const operations=new Set(['watchRoom','readRoom','heartbeat','readPersonal','enterRoom','createRoom','act','vote','displayLink','session','access','runtime','render','offlineNavigation','alTaghiaCreateRoom','alTaghiaEnterRoom','alTaghiaHeartbeat','alTaghiaReadRoom','alTaghiaReadPersonal','alTaghiaAct','alTaghiaScreenPass','alTaghiaPreviewPass','alTaghiaReadPreview','alTaghiaHostPhonePass']);
const codes=new Set(['unavailable','deadline-exceeded','permission-denied','unauthenticated','not-found','aborted','cancelled','internal','unknown','resource-exhausted','invalid-argument','failed-precondition','auth/network-request-failed','auth/invalid-user-token','auth/user-token-expired','auth/user-disabled','auth/user-not-found']);
const reasons=new Set(['unavailable','deadline-exceeded','roomTimeout','sessionInvalid','permission-denied','auth','device','busy','notFound','closed','stale','paused','phase','already','target','forbidden','notReady','storage-unavailable','unknown']);
const kinds=new Set(['Error','TypeError','RangeError','ReferenceError','SyntaxError','FirebaseError']);
const ttl=24*60*60*1000,limit=500,bytes=128*1024;
export function safeError(error){
 try{const code=typeof error?.code==='string'?error.code.replace(/^(functions|firestore)\//,''):'';
 return {code:codes.has(code)?code:'unknown',kind:kinds.has(error?.name)?error.name:'Error'};}catch{return {code:'unknown',kind:'Error'};}
}
export function isTransient(error){return ['unavailable','deadline-exceeded','cancelled','internal','unknown','auth/network-request-failed'].includes(safeError(error).code);}
export function createDiagnostics({enabled=false,surface,storage,now=Date.now}){
 if(!['platform','al-taghia','offline'].includes(surface))throw Error('Invalid diagnostics surface');
 const key='laboon:diagnostics:v1:'+surface;let memory=[],blocked=!storage;
 function sanitize(value){
  if(!value||!events.has(value.event)||!Number.isFinite(value.at)||value.at>now()+60_000||now()-value.at>ttl)return null;
  const release=['connection-recovery-2026-12-13.1','connection-recovery-2026-12-13.2',RELEASE].includes(value.release)?value.release:RELEASE;
  const entry={at:Math.round(value.at),event:value.event,surface,release};
  if(operations.has(value.operation))entry.operation=value.operation;
  if(codes.has(value.code))entry.code=value.code;
  if(reasons.has(value.reason))entry.reason=value.reason;
  if(kinds.has(value.kind))entry.kind=value.kind;
  for(const field of ['durationMs','attempt'])if(Number.isFinite(value[field])&&value[field]>=0)entry[field]=Math.min(field==='attempt'?100:3_600_000,Math.round(value[field]));
  for(const field of ['online','fromCache'])if(typeof value[field]==='boolean')entry[field]=value[field];
  return entry;
 }
 function read(){if(!enabled)return [];if(!blocked){try{const saved=JSON.parse(storage.getItem(key)||'[]');memory=Array.isArray(saved)?saved.map(sanitize).filter(Boolean).slice(-limit):[];}catch{blocked=true;}}
  memory=memory.map(sanitize).filter(Boolean).slice(-limit);while(JSON.stringify(memory).length>bytes)memory.shift();return memory.map(e=>({...e}));}
 function record(event,fields={}){if(!enabled||!events.has(event))return;try{const entry=sanitize({...fields,event,at:now(),release:RELEASE});if(!entry)return;memory=[...read(),entry].slice(-limit);while(JSON.stringify(memory).length>bytes)memory.shift();try{if(!blocked)storage.setItem(key,JSON.stringify(memory));}catch{blocked=true;}}catch{/* Diagnostics must never interrupt a match. */}}
 function clear(){memory=[];try{storage?.removeItem(key);}catch{}}
 return Object.freeze({read,record,clear});
}
