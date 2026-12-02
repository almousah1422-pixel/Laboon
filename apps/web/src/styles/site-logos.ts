import type {SiteLoadingLogo,SiteLogoVariant} from '../../../../packages/shared-types/site-content';
import {contrast} from '../../../../packages/shared-types/brand-theme.ts';
export const SITE_LOGOS:readonly {id:SiteLogoVariant;label:string}[]=[
 {id:'primary-color',label:'الأساسي الملون'},{id:'horizontal-color',label:'الأفقي الملون'},{id:'compactdie-color',label:'الرمز المختصر'},
 {id:'primary-monoteal',label:'أحادي بترولي'},{id:'primary-reverse',label:'الأساسي العكسي'},{id:'horizontal-monoivory',label:'أحادي عاجي عكسي'}
];
export const automaticLoadingLogo:SiteLoadingLogo={mode:'auto',variant:null,url:null};
export const logoAsset=(variant:SiteLogoVariant)=>'/brand/2026/logos/logo-'+variant+'.svg';
export function identifySiteLogo(value:string|null|undefined):SiteLogoVariant|null{if(!value)return null;try{const url=new URL(value,'https://laboon.invalid');if(!value.startsWith('/')&&!['laboon-dev-dmm-2026.web.app','laboon-dev-dmm-2026.firebaseapp.com','127.0.0.1','localhost'].includes(url.hostname))return null;return SITE_LOGOS.find(logo=>url.pathname===logoAsset(logo.id))?.id||null;}catch{return null;}}
export function readableLogoVariant(background:string):SiteLogoVariant{return contrast(background,'#F3EDE1')>contrast(background,'#123B3A')?'primary-reverse':'primary-color';}
export function loadingLogoUrl(value:SiteLoadingLogo|undefined,background:string){if(value?.mode==='official'&&SITE_LOGOS.some(logo=>logo.id===value.variant))return logoAsset(value.variant!);if(value?.mode==='custom'&&value.url){try{const u=new URL(value.url);if(u.protocol==='https:'&&!u.username&&!u.password)return value.url;}catch{}}return logoAsset(readableLogoVariant(background));}
