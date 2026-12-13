// Pages may resume without an online or visibility transition (BFCache / OS process suspension).
export function watchPageWake({wake,window:target=window,document:doc=document,now=Date.now,setTimer=setInterval,clearTimer=clearInterval}){
 let last=now();
 const visible=()=>{if(!doc.hidden){last=now();wake();}};
 const show=event=>{if(event.persisted||now()-last>10000)visible();};
 const online=()=>visible();
 const tick=()=>{const current=now(),gap=current-last;last=current;if(!doc.hidden&&gap>30000)wake();};
 doc.addEventListener('visibilitychange',visible);doc.addEventListener('resume',visible);
 target.addEventListener('pageshow',show);target.addEventListener('online',online);
 const timer=setTimer(tick,2000);
 return()=>{clearTimer(timer);doc.removeEventListener('visibilitychange',visible);doc.removeEventListener('resume',visible);target.removeEventListener('pageshow',show);target.removeEventListener('online',online);};
}
