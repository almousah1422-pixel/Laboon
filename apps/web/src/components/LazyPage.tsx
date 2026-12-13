import {lazy,Suspense,useEffect,useMemo,useState,type ComponentType,type ComponentProps,createElement} from 'react';
import {Alert,Button,LoadingState} from '../../../../packages/design-system';

// Browsers retain a rejected native module import. A user retry may refetch only
// a failed build chunk on this origin; never interpret an arbitrary error as code.
export async function retryChunk<T>(error:unknown):Promise<T>{
 const message=error instanceof Error?error.message:'';
 const match=message.match(/(?:dynamically imported module:|Importing a module script failed:)\s*(https?:\/\/\S+)/i);
 if(!match)throw error;
 const url=new URL(match[1]);
 if(url.origin!==location.origin||!/^\/assets\/[A-Za-z0-9_-]+\.js$/.test(url.pathname)||url.search||url.hash)throw error;
 url.searchParams.set('retry',String(Date.now()));
 return import(/* @vite-ignore */url.href) as Promise<T>;
}

function Waiting({retry}:{retry:()=>void}){
 const [late,setLate]=useState(false);
 useEffect(()=>{const timer=setTimeout(()=>setLate(true),12000);return()=>clearTimeout(timer);},[]);
 return late?<section className="page"><Alert tone="error">استغرق تحميل ملفات الصفحة وقتًا أطول من المتوقع. تحقق من الاتصال ثم أعد المحاولة.</Alert><Button variant="secondary" onClick={retry}>إعادة المحاولة</Button></section>:<LoadingState label="جارٍ تحميل الصفحة…"/>;
}
// Retry the loader, never the document. The browser shares a still-pending module request.
export function lazyPage<M,T extends ComponentType<any>>(load:()=>Promise<M>,select:(module:M)=>{default:T}){
 return function DeferredPage(props:ComponentProps<T>){
  const [attempt,setAttempt]=useState(0),retry=()=>setAttempt(n=>n+1);
  const Component=useMemo(()=>lazy(async()=>{try{try{return select(await load());}catch(error){if(attempt)return select(await retryChunk<M>(error));throw error;}}catch{return{default:()=> <section className="page"><Alert tone="error">تعذّر تحميل ملفات الصفحة. تحقق من الاتصال ثم أعد المحاولة.</Alert><Button variant="secondary" onClick={retry}>إعادة المحاولة</Button></section>} as unknown as {default:T};}}),[attempt]);
  return <Suspense key={attempt} fallback={<Waiting retry={retry}/>}>{createElement(Component as ComponentType<ComponentProps<T>>,props)}</Suspense>;
 };
}

