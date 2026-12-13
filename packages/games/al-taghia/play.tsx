import {preloadPublicFrame} from './preload';
void preloadPublicFrame();
import {Button} from '../../design-system';
import {useCallback,useEffect,useRef,useState} from 'react';
import type {GameModuleProps} from '../../shared-types/games';
import './al-taghia-frame.css';

export default function AlTaghia({gameId}:GameModuleProps){
  const frame=useRef<HTMLIFrameElement>(null);
  const attachFrame=useCallback((node:HTMLIFrameElement|null)=>{
    if(!node){try{frame.current?.contentWindow?.dispatchEvent(new Event('laboon:dispose'));}catch{/* Same-origin entry only. */}}
    frame.current=node;
  },[]);
  const [failed,setFailed]=useState(false);
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{
    const iframe=frame.current,container=iframe?.parentElement;
    if(!iframe||!container)return;
    let content:MutationObserver|undefined,scheduled=0,ready=false;
    const deadline=window.setTimeout(()=>{if(!ready)setFailed(true);},12000);
    const readyCheck=()=>{try{if(iframe.contentDocument?.getElementById('root')?.childElementCount){ready=true;window.clearTimeout(deadline);setFailed(false);}}catch{/* Keep the finite bootstrap error; no credentials cross origins. */}};
    // Only the shared board uses the space below the existing platform toolbar.
    // Individual player and phones-mode documents keep their original frame size.
    const fit=()=>{
      scheduled=0;
      let shared=false;
      try{shared=Boolean(iframe.contentDocument?.querySelector('.board-display'));}catch{/* Same-origin game entry only. */}
      container.dataset.sharedBoard=String(shared);
      if(!shared){container.style.removeProperty('--shared-frame-height');return;}
      const shell=container.closest('.game-display');
      const expanded=document.fullscreenElement===shell||shell?.classList.contains('game-display--fallback');
      const top=container.getBoundingClientRect().top+(expanded?0:window.scrollY);
      container.style.setProperty('--shared-frame-height',`${Math.max(0,window.innerHeight-top-12)}px`);
    };
    const schedule=()=>{if(!scheduled)scheduled=requestAnimationFrame(fit);};
    const watch=()=>{
      content?.disconnect();
      try{const root=iframe.contentDocument?.getElementById('root');if(root){content=new MutationObserver(()=>{readyCheck();schedule();});content.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});}}catch{/* A failed entry retains the normal frame. */}
      readyCheck();schedule();
    };
    const size=new ResizeObserver(schedule);
    size.observe(container.closest('.game-display')??container);
    const header=document.querySelector('.site-header');if(header)size.observe(header);
    iframe.addEventListener('load',watch);window.addEventListener('resize',schedule);document.addEventListener('fullscreenchange',schedule);document.addEventListener('webkitfullscreenchange',schedule);
    watch();
    return()=>{window.clearTimeout(deadline);content?.disconnect();size.disconnect();cancelAnimationFrame(scheduled);iframe.removeEventListener('load',watch);window.removeEventListener('resize',schedule);document.removeEventListener('fullscreenchange',schedule);document.removeEventListener('webkitfullscreenchange',schedule);};
  },[attempt]);
  const gameUrl=new URL('/al-taghia/index.html',location.origin);
  gameUrl.search=location.search;gameUrl.hash=location.hash;
  return <section className="al-taghia-frame" aria-label="الطاغية">
    {failed?<p role="alert">لم يكتمل تحميل ملفات اللعبة. تحقق من الاتصال ثم أعد المحاولة. <Button variant="secondary" onClick={()=>{setFailed(false);setAttempt(n=>n+1);}}>إعادة المحاولة</Button></p>:null}
    <iframe key={attempt} ref={attachFrame} title={gameId==='al-taghia'?'الطاغية':'اللعبة'} src={gameUrl.href}
      allow="fullscreen; clipboard-write" allowFullScreen onError={()=>setFailed(true)} />
  </section>;
}
