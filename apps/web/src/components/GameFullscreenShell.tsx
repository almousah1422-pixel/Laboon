import {useEffect,useRef,useState,type ReactNode} from 'react';
import {Button} from '../../../../packages/design-system';

type WebkitFullscreenElement=HTMLElement&{webkitRequestFullscreen?:()=>Promise<void>|void};
type WebkitFullscreenDocument=Document&{webkitFullscreenElement?:Element|null;webkitExitFullscreen?:()=>Promise<void>|void};

export function GameFullscreenShell({children}:{children:ReactNode}){
 const host=useRef<HTMLDivElement>(null);const [fullscreen,setFullscreen]=useState(false),[fallback,setFallback]=useState(false);
 const expanded=fullscreen||fallback;
 useEffect(()=>{
  const doc=document as WebkitFullscreenDocument;
  const onFullscreenChange=()=>setFullscreen(doc.fullscreenElement===host.current||doc.webkitFullscreenElement===host.current);
  const onKeyDown=(event:KeyboardEvent)=>{if(event.key==='Escape'&&fallback){event.preventDefault();setFallback(false);}};
  document.addEventListener('fullscreenchange',onFullscreenChange);
  document.addEventListener('webkitfullscreenchange',onFullscreenChange);
  document.addEventListener('keydown',onKeyDown);
  return()=>{document.removeEventListener('fullscreenchange',onFullscreenChange);document.removeEventListener('webkitfullscreenchange',onFullscreenChange);document.removeEventListener('keydown',onKeyDown);};
 },[fallback]);
 useEffect(()=>{
  if(!fallback)return;
  const previous=document.body.style.overflow;document.body.style.overflow='hidden';
  return()=>{document.body.style.overflow=previous;};
 },[fallback]);
 async function toggleFullscreen(){
  if(fallback){setFallback(false);return;}
  if(fullscreen){const doc=document as WebkitFullscreenDocument;try{if(doc.exitFullscreen)await doc.exitFullscreen();else await doc.webkitExitFullscreen?.();}catch{/* The browser may already have exited. */}return;}
  const element=host.current as WebkitFullscreenElement|null;if(!element)return;
  try{if(element.requestFullscreen)await element.requestFullscreen();else if(element.webkitRequestFullscreen)await element.webkitRequestFullscreen();else{setFallback(true);return;}setFullscreen(true);}catch{setFallback(true);}
 }
 return <div ref={host} className={`game-display${fallback?' game-display--fallback':''}`}>
  <div className="game-display__toolbar"><Button type="button" variant="secondary" className="game-display__toggle" aria-pressed={expanded} onClick={()=>void toggleFullscreen()}><span aria-hidden="true">⛶</span>{expanded?'تصغير اللعبة':'تكبير اللعبة'}</Button></div>
  <div className="game-display__content">{children}</div>
 </div>;
}
