// Only verification flags cross the same-origin frame boundary; never credentials.
const key='__laboonVerification',event='laboon-verification';
export function setSessionVerified(source,verified){
 if(typeof window==='undefined'||!['session','access'].includes(source))return;
 const flags=window[key]??={session:true,access:true};flags[source]=Boolean(verified);
 window.dispatchEvent(new Event(event));
}
export function sessionVerified(){try{if(typeof window==='undefined')return true;const flags=window.parent[key];return flags?flags.session&&flags.access:true;}catch{return false;}}
export function watchSessionVerification(callback){if(typeof window==='undefined')return()=>{};try{const target=window.parent,update=()=>callback(sessionVerified());target.addEventListener(event,update);update();return()=>target.removeEventListener(event,update);}catch{callback(false);return()=>{};}}
