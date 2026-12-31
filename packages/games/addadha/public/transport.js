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

export function gameObserver(eventUrl,read){
  if(!cloud)return new EventSource(eventUrl);
  let closed=false,timer;
  const observer={
    onmessage:null,onerror:null,
    failureHandlers:new Map(),
    addEventListener(name,callback){this.failureHandlers.set(name,callback);},
    close(){closed=true;clearTimeout(timer);},
  };
  async function refresh(){
    try{
      const state=await read();
      if(!closed)observer.onmessage?.({data:JSON.stringify(state)});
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
    }
    if(!closed)timer=setTimeout(refresh,document.hidden?6000:2000);
  }
  timer=setTimeout(refresh,0);
  return observer;
}
