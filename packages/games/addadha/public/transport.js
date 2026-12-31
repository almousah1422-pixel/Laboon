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

export function gameObserver(eventUrl,read,initial,{display=false,subscribe}={}){
  if(!cloud)return new EventSource(eventUrl);
  let state=initial,closed=false,live=false,started=false,pending=false;
  let check,checkAt=Infinity,deadline,request,unsubscribe,signal,generation=0;
  let wanted=initial.revision,clockOffset=0;
  const page=globalThis.document;
  const runtimeModule='/__addadha/live-sdk.js';
  const listen=subscribe??(async(...args)=>(await import(/* @vite-ignore */ runtimeModule)).watchRoomSignal(...args));

  const observer={
    onmessage:null,onerror:null,
    failureHandlers:new Map(),
    addEventListener(name,callback){this.failureHandlers.set(name,callback);},
    accept(next){return accept(next);},
    close(){
      closed=true;
      clearCheck();
      clearTimeout(deadline);
      unsubscribe?.();
      request?.abort();
      page?.removeEventListener('visibilitychange',onVisible);
      globalThis.window?.removeEventListener('online',refresh);
    },
  };

  function clearCheck(){
    clearTimeout(check);
    checkAt=Infinity;
  }
  function schedule(delay){
    if(closed||Date.now()+delay>=checkAt)return;
    clearCheck();
    checkAt=Date.now()+delay;
    check=setTimeout(()=>{checkAt=Infinity;void refresh();},delay);
  }
  function ensureCheck(){
    schedule(live?(state.phase==='running'?4500:10_000):1800);
  }
  function onVisible(){if(!page.hidden)void refresh();}
  function accept(next,direct=false){
    if(closed||!isCurrentRoomState(state,next))return false;
    state=next;
    wanted=Math.max(wanted,next.revision);
    if(!direct&&Number.isFinite(next.serverTime))clockOffset=next.serverTime-Date.now();
    clearTimeout(deadline);
    if(next.phase==='running'&&Number.isFinite(next.deadline)){
      const remaining=next.deadline-Date.now()-clockOffset;
      deadline=setTimeout(refresh,Math.max(100,remaining+80));
    }
    if(next.signal&&next.signal!==signal)void connect(next.signal);
    return true;
  }
  function publish(next,direct=false){
    if(accept(next,direct))observer.onmessage?.({data:JSON.stringify(next)});
  }
  function displayBoard(update,key){
    if(!display||typeof update.board!=='string')return false;
    let board;
    try{board=JSON.parse(update.board);}catch{return false;}
    if(board?.id!==state.id||board.revision!==update.revision||board.revision<wanted)return false;
    if(board.revision>state.revision){
      publish({...board,signal:key,serverTime:Date.now()+clockOffset},true);
      if(!request){clearCheck();ensureCheck();}
    }
    return true;
  }
  async function connect(key){
    unsubscribe?.();
    unsubscribe=undefined;
    const version=++generation;
    live=false;
    signal=key;
    schedule(1200);
    const receive=update=>{
      if(closed||version!==generation)return;
      if(update.fromCache){live=false;schedule(1200);return;}
      const reconnect=started&&!live;
      started=true;
      live=true;
      if(Number.isSafeInteger(update.revision))wanted=Math.max(wanted,update.revision);
      if(!displayBoard(update,key)&&(reconnect||update.revision===undefined||(!request&&wanted>state.revision)))void refresh();
      ensureCheck();
    };
    const fail=()=>{
      if(closed||version!==generation)return;
      generation++;
      signal=undefined;
      live=false;
      schedule(1200);
    };
    try{
      const stop=await listen(key,receive,fail);
      if(closed||version!==generation)stop();else unsubscribe=stop;
    }catch{fail();}
  }
  async function refresh(){
    if(closed)return;
    if(request){pending=true;return;}
    clearCheck();
    const controller=new AbortController();
    request=controller;
    const timeout=setTimeout(()=>controller.abort(),5500);
    try{
      const aborted=new Promise((_,reject)=>controller.signal.addEventListener('abort',()=>reject(Error('تعذّر تحديث الغرفة.')),{once:true}));
      const next=await Promise.race([read(controller.signal),aborted]);
      if(next.revision>=wanted)publish(next);
      else if(state.revision<wanted)schedule(250);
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
      schedule(1200);
    }finally{
      clearTimeout(timeout);
      request=undefined;
    }
    if(pending){pending=false;void refresh();}
    else ensureCheck();
  }
  accept(initial);
  schedule(1200);
  page?.addEventListener('visibilitychange',onVisible);
  globalThis.window?.addEventListener('online',refresh);
  return observer;
}
