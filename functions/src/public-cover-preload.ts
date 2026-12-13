import {createHash} from 'node:crypto';
type Variant={path:string;width:number;height:number;bytes:number};
// Only approved development copies can enter the head. No arbitrary image URL,
// token, customer data or private route is emitted by this helper.
export function publicCoverPreload(project:string|undefined,src:string|undefined|null,manifest:Record<string,Variant[]>){
 if(project!=='laboon-dev-dmm-2026'||!src)return '';
 const variants=manifest[createHash('sha256').update(src).digest('hex')];
 if(!variants?.length||variants.some(v=>!/^\/optimized\/cover-\d+x\d+-[a-f0-9]{16}\.webp$/.test(v.path)||!Number.isSafeInteger(v.width)||v.width<=0||v.width>10000))return '';
 const selected=[...variants].sort((a,b)=>a.width-b.width),largest=selected.at(-1)!;
 return `<link rel="preload" as="image" href="${largest.path}" imagesrcset="${selected.map(v=>v.path+' '+v.width+'w').join(', ')}" imagesizes="(max-width:680px) calc(100vw - 32px), 640px" fetchpriority="high"/>`;
}
