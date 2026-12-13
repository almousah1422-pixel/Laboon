// Fetch only public static code. Do not mount a frame, authenticate, or read room data.
let flight:Promise<void>|undefined;let validUntil=0;
export function preloadPublicFrame(){
 if(Date.now()<validUntil)return Promise.resolve();
 if(flight)return flight;
 flight=collect().then(ok=>{if(ok)validUntil=Date.now()+30_000;}).finally(()=>{flight=undefined;});return flight;
}
async function collect(){
 if(typeof document==='undefined')return false;
 try{const response=await fetch('/al-taghia/index.html',{credentials:'omit',cache:'no-cache'});if(!response.ok)return false;
 const html=new DOMParser().parseFromString(await response.text(),'text/html');
 for(const element of html.querySelectorAll('script[src],link[rel="stylesheet"][href],link[rel="modulepreload"][href]')){const path=element.getAttribute('src')||element.getAttribute('href');if(!path)continue;const url=new URL(path,location.origin);if(url.origin!==location.origin||!url.pathname.startsWith('/al-taghia/assets/'))continue;
 if([...document.querySelectorAll('link[data-game-preload]')].some(link=>(link as HTMLLinkElement).href===url.href))continue;
 const link=document.createElement('link');link.dataset.gamePreload='true';link.href=url.href;link.crossOrigin='anonymous';link.setAttribute('fetchpriority','low');link.rel=element.tagName==='SCRIPT'||element.getAttribute('rel')==='modulepreload'?'modulepreload':'prefetch';if(link.rel==='prefetch')link.as='style';document.head.append(link);}
 return true;}catch{/* Normal frame loading remains the fallback. */return false;}
}
