import type {CSSProperties} from 'react';
import {useLocation} from 'react-router';
import {isGameSurface} from '../styles/site-brand';
export type BrandSymbolNumber=1|2|3|4|5|6|7|8;
export function BrandMark({symbol,className='',label,platform=false}:{symbol:BrandSymbolNumber;className?:string;label?:string;platform?:boolean}){const path=useLocation().pathname;const modern=platform||!isGameSurface(path);const number=String(symbol).padStart(2,'0');const icon=['gather','play','activate','challenge','think','compete','achieve','dialogue'][symbol-1];return <span className={`brand-mark ${className}`} role={label?'img':undefined} aria-label={label} aria-hidden={label?undefined:true}><img src={modern?`/brand/2026/icons/icon-${icon}-teal.svg`:`/brand/symbols/symbol_${number}.png`} alt="" loading="lazy" style={{'--brand-mark-zoom':'270%'} as CSSProperties}/></span>;}
export function BrandLogo({src,alt,official=true}:{src:string|null;alt:string;official?:boolean}){return <span className={`brand-logo${official?' brand-logo--official':''}`} aria-hidden={src?undefined:true}>{src&&<img className="ds-logo" src={src} alt={alt}/>}</span>;}
