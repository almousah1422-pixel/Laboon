// Lease recovery never replays decisions. The server rechecks the existing membership on every resume.
export function startRoomLease({heartbeat,restore,retryable,onVerified,onRestored,onIssue,onRecovering=()=>{},event=()=>{},
 now=Date.now,setTimer=setTimeout,clearTimer=clearTimeout,heartbeatMs=20000,random=Math.random}){
 let active=true,flight=false,restoringFlight=false,needsRestore=false,queued=false,failures=0,timer,lastWake=-Infinity;
 const clear=()=>{if(timer!==undefined)clearTimer(timer);timer=undefined;};
 const schedule=delay=>{clear();if(active)timer=setTimer(()=>{timer=undefined;void run();},delay);};
 async function run(){
  if(!active||flight)return;clear();flight=true;const restoring=needsRestore;restoringFlight=restoring;let terminal=false,again=false;
  if(restoring)onRecovering(true);
  try{
   const value=restoring?await restore():await heartbeat();
   if(!active)return;
   if(restoring)onRestored(value);
   if(value?.closed||value?.board?.phase==='closed')terminal=true;
   needsRestore=queued;failures=0;if(!queued){onIssue(null);onVerified(true);}event(restoring?'lease-restored':'lease-ok');
  }catch(error){
   if(!active)return;onVerified(false);onIssue(error);event('lease-error',{error});
   needsRestore=true;failures++;
   if(!retryable(error)){queued=false;terminal=true;}
  }finally{
   flight=false;if(active){onRecovering(false);
    again=queued;queued=false;
   }
  }
  if(!active||terminal)return;
  if(again){needsRestore=true;void run();return;}
  schedule(failures?Math.round(Math.min(20000,1000*2**Math.min(failures-1,5))*(.8+.4*random())):heartbeatMs);
 }
 // A wake during an outstanding request requires one subsequent authoritative restore.
 const wake=(manual=false)=>{
  if(!active)return;
  if(!manual&&now()-lastWake<1000)return;
  lastWake=now();event('lease-wake');needsRestore=true;onVerified(false);onRecovering(true);clear();
  if(flight){if(!manual||!restoringFlight)queued=true;return;}
  void run();
 };
 // Entry/create has just renewed the lease; do not immediately duplicate that request.
 schedule(heartbeatMs);
 return {wake,stop(){if(!active)return;active=false;clear();},pending:()=>flight};
}
