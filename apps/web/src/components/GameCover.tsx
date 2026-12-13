import {useEffect,useState} from 'react';
import {environment} from '../../../../packages/core/firebase';
import {publicCoverMedia} from '../../../../packages/core/public-cover-media';
import {createPublicImageResolver} from '../../../../packages/core/transport/public-image.mjs';
type Props={src?:string|null;alt:string;loading?:'eager'|'lazy'};
const resolveImage=createPublicImageResolver(environment.projectId,publicCoverMedia);
export function GameCover({src,alt,loading='lazy'}:Props){
 const optimize=environment.projectId==='laboon-dev-dmm-2026'&&!!src?.startsWith('https://firebasestorage.googleapis.com/v0/b/laboon-dev-dmm-2026.firebasestorage.app/o/');
 const [image,setImage]=useState<{original?:string|null;src?:string|null;srcSet?:string}>(()=>({original:src,src:optimize?undefined:src}));
 useEffect(()=>{let active=true;if(optimize&&src)void resolveImage(src).then(value=>{if(active)setImage({original:src,...value});});else setImage({original:src,src});return()=>{active=false;};},[src,optimize]);
 const value=image.original===src?image:{src:optimize?undefined:src};
 return src?<img className="game-cover" src={value.src||undefined} srcSet={value.srcSet} sizes="(max-width:680px) calc(100vw - 32px), 640px" alt={alt} loading={loading} decoding="async" fetchPriority={loading==='eager'?'high':'low'} onError={()=>{if(value.src!==src)setImage({original:src,src});}}/>:<div className="game-cover game-cover--placeholder" role="img" aria-label={`غلاف ${alt}`}><img src="/brand/laboon-symbol.png" alt=""/><span>{alt}</span></div>;
}
