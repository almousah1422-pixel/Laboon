// An instance-local scheduling hint only. Firestore still validates and commits every operation.
// A slow predecessor, a full queue or another instance always falls back to ordinary transactions.
export function createRoomTurn({maxRooms=64,maxPending=16,maxTotal=256,maxWaitMs=500,
  setTimer=setTimeout,clearTimer=clearTimeout}={}) {
  const rooms=new Map<string,{tail:Promise<unknown>;pending:number}>();
  let total=0;
  return function turn<T>(key:string,run:()=>Promise<T>):Promise<T> {
    const previous=rooms.get(key);
    if(total>=maxTotal || (previous ? previous.pending>=maxPending : rooms.size>=maxRooms))
      return Promise.resolve().then(run);
    const state=previous??{tail:Promise.resolve(),pending:0};
    rooms.set(key,state);state.pending++;total++;
    const before=state.tail.catch(()=>{});
    let started=false,timer:ReturnType<typeof setTimeout>|undefined;
    let resolve!:(value:T)=>void,reject!:(error:unknown)=>void;
    const result=new Promise<T>((yes,no)=>{resolve=yes;reject=no;});
    // Handle a fallback failure even if an earlier transaction has not settled yet.
    void result.catch(()=>{});
    const start=()=>{if(started)return;started=true;clearTimer(timer);
      void Promise.resolve().then(run).then(resolve,reject);
    };
    state.tail=before.then(()=>result).catch(()=>{});
    void before.then(start);
    timer=setTimer(start,maxWaitMs);
    return result.finally(()=>{
      clearTimer(timer);state.pending--;total--;
      if(state.pending===0&&rooms.get(key)===state)rooms.delete(key);
    });
  };
}
