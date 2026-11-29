import {useRef,useState} from 'react';
import type {GameModuleProps} from '../../shared-types/games';
import './secret-hitler-frame.css';

export default function SecretHitler({gameId}:GameModuleProps){
  const frame=useRef<HTMLIFrameElement>(null);
  const [failed,setFailed]=useState(false);
  const gameUrl=new URL('/secret-hitler/index.html',location.origin);
  gameUrl.search=location.search;gameUrl.hash=location.hash;
  return <section className="secret-hitler-frame" aria-label="هتلر السري">
    {failed?<p role="alert">تعذّر تحميل اللعبة. أعد المحاولة أو ارجع إلى ألعابك.</p>:null}
    <iframe ref={frame} title={gameId==='secret-hitler'?'هتلر السري':'اللعبة'} src={gameUrl.href}
      allow="fullscreen; clipboard-write" allowFullScreen onError={()=>setFailed(true)} />
  </section>;
}
