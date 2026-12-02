import {useEffect,useState} from 'react';
export function ConnectionStatus(){
  const [offline,setOffline]=useState(!navigator.onLine);
  useEffect(()=>{const update=()=>setOffline(!navigator.onLine);window.addEventListener('online',update);window.addEventListener('offline',update);return()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update);};},[]);
  return offline?<div className="pwa-connection-status" role="status">انقطع الاتصال بالإنترنت. تحقق من اتصالك لمتابعة اللعب؛ الألعاب الجماعية والتحقق من الاشتراكات يحتاجان إلى اتصال.</div>:null;
}
