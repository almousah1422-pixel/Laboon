// Bounded in-memory diagnostics only. No persistence, network, payloads or identities.
export interface PerformanceSample {name:string;ms:number;ok:boolean;at:number}
const samples:PerformanceSample[]=[];
const counters:Record<string,number>={};
export function recordMetric(name:string,ms:number,ok=true){if(!/^[a-zA-Z][a-zA-Z0-9_.-]{0,70}$/.test(name)||!Number.isFinite(ms))return;samples.push({name,ms:Math.round(Math.max(0,ms)*1_000_000)/1_000_000,ok,at:Date.now()});if(samples.length>200)samples.shift();counters[name]=(counters[name]||0)+1;}
export async function timed<T>(name:string,run:()=>Promise<T>):Promise<T>{const start=performance.now();try{const value=await run();recordMetric(name,performance.now()-start);return value;}catch(error){recordMetric(name,performance.now()-start,false);throw error;}}
export function readPerformance(){return {samples:samples.map(s=>({...s})),counters:{...counters}};}
let installed=false;
export function observePerformance(){
 if(installed||typeof window==='undefined')return;installed=true;
 Object.defineProperty(window,'laboonPerformance',{value:readPerformance,configurable:true});
 for(const type of ['paint','largest-contentful-paint','layout-shift','event'])try{const observer=new PerformanceObserver(list=>{for(const entry of list.getEntries()){
 if(type==='paint')recordMetric(entry.name==='first-contentful-paint'?'web.fcp':'web.paint',entry.startTime);
 else if(type==='largest-contentful-paint')recordMetric('web.lcp',entry.startTime);
 else if(type==='layout-shift'){const shift=entry as PerformanceEntry&{hadRecentInput:boolean;value:number};if(!shift.hadRecentInput)recordMetric('web.layoutShift',shift.value);}
 else recordMetric('web.interaction',entry.duration);
 }});observer.observe({type,buffered:true});}catch{/* Feature detection: unsupported observers are optional. */}
}
