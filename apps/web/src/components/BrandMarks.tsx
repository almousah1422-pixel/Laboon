import type {CSSProperties} from 'react';
export type BrandSymbolNumber=1|2|3|4|5|6|7|8;
export function BrandMark({symbol,className='',label}:{symbol:BrandSymbolNumber;className?:string;label?:string}){const number=String(symbol).padStart(2,'0');return <span className={`brand-mark ${className}`} role={label?'img':undefined} aria-label={label} aria-hidden={label?undefined:true}><img src={`/brand/symbols/symbol_${number}.png`} alt="" loading="lazy" style={{'--brand-mark-zoom':'270%'} as CSSProperties}/></span>;}
export function BrandLogo({src,alt,official=true}:{src:string|null;alt:string;official?:boolean}){return <span className={`brand-logo${official?' brand-logo--official':''}`} aria-hidden={src?undefined:true}>{src&&<img className="ds-logo" src={src} alt={alt} />}</span>;}
