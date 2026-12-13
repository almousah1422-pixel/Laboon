// Owns subscriptions, fallback and probes; stale async results cannot outlive a mode.
export function startRoomSync({subscribeBoard,subscribePresence,readRoom,retryable,onBoard,onPresence,onIssue,onSyncing,event=()=>{},setTimer=setTimeout,clearTimer=clearTimeout,random=Math.random}){
 let active=true,polling=false,live=false,listeners=0,reads=0,failures=0,probes=0,highest=-1,boardFresh=false,presenceFresh=false;
 let boardStop,presenceStop,deadline,pollTimer,probeTimer;
 const clear=name=>{const value=name==='deadline'?deadline:name==='poll'?pollTimer:probeTimer;if(value!==undefined)clearTimer(value);if(name==='deadline')deadline=undefined;else if(name==='poll')pollTimer=undefined;else probeTimer=undefined;};
 const deliver=board=>{if(typeof board.version==='number'){if(board.version<highest)return;highest=board.version;}onBoard(board);};
 const stopListeners=()=>{listeners++;clear('deadline');boardStop?.();presenceStop?.();boardStop=presenceStop=undefined;};
 const stopPolling=()=>{reads++;polling=false;clear('poll');clear('probe');};
 const stop=()=>{if(!active)return;active=false;stopListeners();stopPolling();event('sync-stop');};
 const terminal=error=>{onIssue(error);onSyncing(true);stop();};
 const delay=(base,count)=>Math.round(Math.min(30000,base*2**Math.min(count,5))*(.8+.4*random()));
 function scheduleProbe(){if(!active||!polling||probeTimer!==undefined)return;probeTimer=setTimer(()=>{probeTimer=undefined;probe();},delay(5000,probes++));}
 function fail(error,generation){if(!active||generation!==listeners)return;event('listener-error',{error});stopListeners();live=false;
  if(!retryable(error)){terminal(error);return;}
  if(!polling){onIssue(error);onSyncing(true);polling=true;event('poll-start');void poll();}
  scheduleProbe();
 }
 async function poll(){if(!active||!polling)return;const generation=++reads;
  try{const fresh=await readRoom();if(!active||!polling||generation!==reads)return;failures=0;deliver(fresh.board);onPresence(fresh.presence);onIssue(null);onSyncing(false);event('poll-ok');pollTimer=setTimer(poll,3000);}
  catch(error){if(!active||!polling||generation!==reads)return;event('poll-error',{error});onIssue(error);onSyncing(true);if(!retryable(error)){terminal(error);return;}pollTimer=setTimer(poll,delay(3000,failures++));}
 }
 function armDeadline(generation){if(deadline===undefined)deadline=setTimer(()=>fail({code:'roomTimeout'},generation),10000);}
 function confirm(generation){if(!active||generation!==listeners||!boardFresh||!presenceFresh)return;
  clear('deadline');if(!live){live=true;probes=0;stopPolling();event('listener-live');}
  onIssue(null);onSyncing(false);
 }
 function probe(){if(!active)return;stopListeners();boardFresh=false;presenceFresh=false;const generation=listeners;event(polling?'listener-probe':'listener-start');
  deadline=setTimer(()=>fail({code:'roomTimeout'},generation),10000);
  try{
   const releaseBoard=subscribeBoard(snapshot=>{if(!active||generation!==listeners)return;
    if(snapshot.fromCache){boardFresh=false;live=false;if(!polling)onSyncing(true);armDeadline(generation);return;}
    if(!snapshot.exists){fail({code:'notFound'},generation);return;}
    boardFresh=true;deliver(snapshot.board);confirm(generation);
   },error=>fail(error,generation));
   if(!active||generation!==listeners){releaseBoard();return;}boardStop=releaseBoard;
   const releasePresence=subscribePresence(snapshot=>{if(!active||generation!==listeners)return;
    if(snapshot.fromCache){presenceFresh=false;live=false;if(!polling)onSyncing(true);armDeadline(generation);return;}
    presenceFresh=true;onPresence(snapshot.presence);confirm(generation);
   },error=>fail(error,generation));
   if(!active||generation!==listeners)releasePresence();else presenceStop=releasePresence;
  }catch(error){fail(error,generation);}
 }
 onSyncing(true);probe();return stop;
}
