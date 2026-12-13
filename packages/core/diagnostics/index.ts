import {environment} from '../firebase';
import {createDiagnostics,RELEASE,safeError} from './events.mjs';
export {safeError,isTransient} from './events.mjs';
const enabled=environment.environment==='development'||environment.environment==='local';
let logger:ReturnType<typeof createDiagnostics>|undefined,installed=false;
let exportSnapshot:(()=>string)|undefined;
const storage=()=>{try{return window.sessionStorage;}catch{return undefined;}};
export function diagnostic(event:string,fields:Record<string,unknown>={}){logger?.record(event,fields);}
export function installDiagnostics(surface:'platform'|'al-taghia'){
 if(installed||typeof window==='undefined'||!enabled)return;installed=true;
 logger=createDiagnostics({enabled,surface,storage:storage()});
 const read=()=>({release:RELEASE,events:(['platform','al-taghia','offline'] as const).flatMap(s=>s===surface?logger!.read():createDiagnostics({enabled,surface:s,storage:storage()}).read()).sort((a:{at:number},b:{at:number})=>a.at-b.at)});
 exportSnapshot=()=>JSON.stringify(read());
 Object.defineProperty(window,'laboonDiagnostics',{configurable:true,value:Object.freeze({read,export:()=>JSON.stringify(read()),clear:()=>{for(const s of ['platform','al-taghia','offline'])createDiagnostics({enabled,surface:s,storage:storage()}).clear();logger?.clear();}})});
 window.addEventListener('online',()=>diagnostic('online',{online:true}));
 window.addEventListener('offline',()=>diagnostic('offline',{online:false}));
 document.addEventListener('visibilitychange',()=>diagnostic(document.hidden?'hidden':'visible'));
 window.addEventListener('error',event=>diagnostic('runtime-error',{operation:'runtime',...safeError(event.error)}));
 window.addEventListener('unhandledrejection',event=>diagnostic('unhandled-rejection',{operation:'runtime',...safeError(event.reason)}));
 diagnostic('installed',{online:navigator.onLine});
}

// User-initiated, development-only export; the closed event schema is reapplied while reading.
export async function copyDiagnostics(){
 if(!enabled||!exportSnapshot||typeof navigator==='undefined'||!navigator.clipboard?.writeText)return false;
 try{await navigator.clipboard.writeText(exportSnapshot());return true;}catch{return false;}
}
