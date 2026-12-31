export const cloud=typeof document!=='undefined'&&document.documentElement.dataset.runtime==='firebase';
let inFlight;

function frameCredentials(){
  if(!cloud||window.parent===window)return Promise.resolve({});
  return inFlight??=new Promise((resolve,reject)=>{
    const id=crypto.randomUUID();
    const cleanup=()=>{
      clearTimeout(timeout);
      window.removeEventListener('message',receive);
    };
    const receive=event=>{
      if(event.origin!==location.origin||event.source!==window.parent||
        event.data?.type!=='addadha:authorization'||event.data.id!==id)return;
      cleanup();
      if(event.data.headers)resolve(event.data.headers);
      else reject(Error('سجّل الدخول من حساب لعبون لفتح عدّدها.'));
    };
    const timeout=setTimeout(()=>{
      cleanup();
      reject(Error('تعذّر التحقق من جلسة لعبون.'));
    },8000);
    window.addEventListener('message',receive);
    window.parent.postMessage({type:'addadha:credentials',id},location.origin);
  }).finally(()=>{inFlight=undefined;});
}

export async function gameFetch(path,options={}){
  const endpoint=new URL(path,location.href);
  if(endpoint.origin!==location.origin||!endpoint.pathname.startsWith('/__addadha/'))throw Error('عنوان عدّدها غير صالح.');
  const headers=await frameCredentials();
  return fetch(endpoint,{...options,cache:'no-store',redirect:'error',headers:{...options.headers,...headers}});
}

export function isCurrentRoomState(current,next){
  return !current||(current.id===next.id&&next.revision>=current.revision);
}

export function gameObserver(eventUrl,read,initial,{verify=false,subscribe}={}){
  if(!cloud)return new EventSource(eventUrl);
  let state=initial,closed=false,reading=false,pending=false,live=false,started=false;
  let retry,deadline,heartbeat,unsubscribe,signal;
  const runtimeModule='/__addadha/live-sdk.js';
  const listen=subscribe??(async(...args)=>(await import(/* @vite-ignore */ runtimeModule)).watchRoomSignal(...args));
  const observer={
    onmessage:null,onerror:null,
    failureHandlers:new Map(),
    addEventListener(name,callback){this.failureHandlers.set(name,callback);},
    accept(next){
      if(closed||!isCurrentRoomState(state,next))return false;
      state=next;
      clearTimeout(deadline);
      if(next.phase==='running'&&Number.isFinite(next.deadline)){
        const remaining=next.deadline-next.serverTime;
        deadline=setTimeout(refresh,Math.max(100,remaining+80));
      }
      if(next.signal&&next.signal!==signal)connect(next.signal);
      return true;
    },
    close(){closed=true;clearTimeout(retry);clearTimeout(deadline);clearInterval(heartbeat);unsubscribe?.();},
  };
  function schedule(delay){
    clearTimeout(retry);
    retry=setTimeout(()=>{retry=undefined;void refresh();},delay);
  }
  function fallback(delay=10_000){
    if(!closed&&!live)schedule(delay);
  }
  async function connect(key){
    unsubscribe?.();
    live=false;
    signal=key;
    fallback();
    const receive=update=>{
      if(closed||key!==signal)return;
      if(update.fromCache){live=false;fallback();return;}
      const reconnect=started&&!live;
      started=true;
      live=true;
      clearTimeout(retry);
      retry=undefined;
      if(reconnect||update.revision===undefined||update.revision>state.revision)void refresh();
    };
    const fail=()=>{
      if(closed||key!==signal)return;
      signal=undefined;
      live=false;
      fallback();
    };
    try{
      const stop=await listen(key,receive,fail);
      if(closed||key!==signal)stop();else unsubscribe=stop;
    }catch{fail();}
  }
  async function refresh(){
    if(closed)return;
    if(reading){pending=true;return;}
    reading=true;
    try{
      const next=await read();
      if(observer.accept(next))observer.onmessage?.({data:JSON.stringify(next)});
    }catch(error){
      if(closed)return;
      if(error.status===404&&observer.failureHandlers.has('closed')){
        observer.close();
        observer.failureHandlers.get('closed')();
        return;
      }
      if(error.status===400&&observer.failureHandlers.has('removed')){
        observer.close();
        observer.failureHandlers.get('removed')();
        return;
      }
      observer.onerror?.(error);
      schedule(3000);
    }finally{
      reading=false;
    }
    if(pending){pending=false;void refresh();}
    else if(!live&&!retry)fallback();
  }
  observer.accept(initial);
  if(!initial.signal)fallback(1000);
  if(verify)heartbeat=setInterval(refresh,30_000);
  return observer;
}
