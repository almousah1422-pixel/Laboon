import {createHash} from 'node:crypto';import {publicMedia} from './generated/public-media';import type {SiteContent} from '../../packages/shared-types/site-content.js' with {"resolution-mode":"import"};
export function optimizePublicMedia(content:SiteContent,project=process.env.GCLOUD_PROJECT,manifest=publicMedia):SiteContent{
 if(project!=='laboon-dev-dmm-2026')return content;
 const resolve=(url:string|null)=>url?manifest[createHash('sha256').update(url).digest('hex')]:undefined;
 const absolute=(path:string)=>'https://laboon-dev-dmm-2026.web.app'+path;
 const hero=resolve(content.heroImageUrl),full=hero?.at(-1);
 return {...content,...(full?{heroImageUrl:absolute(full.path),heroImageWidth:full.width,heroImageHeight:full.height,heroImageSrcSet:hero!.map(v=>absolute(v.path)+' '+v.width+'w').join(', ')}:{}),banners:content.banners.map(banner=>{const variants=resolve(banner.imageUrl),full=variants?.at(-1);return full?{...banner,imageUrl:absolute(full.path),imageWidth:full.width,imageHeight:full.height,imageSrcSet:variants!.map(v=>absolute(v.path)+' '+v.width+'w').join(', ')}:banner;})};
}
