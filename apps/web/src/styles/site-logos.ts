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
// A missing legacy selection has one stable default, independent of either background.
export function headerLogoUrl(value:string|null|undefined){return value||logoAsset('horizontal-color');}
// Retain legacy loading preferences in storage, but presentation is now automatic only.
export function loadingLogoUrl(_value:SiteLoadingLogo|undefined,background:string){return '/brand/2026/logos/logo-compactdie-'+(contrast(background,'#F3EDE1')>contrast(background,'#123B3A')?'reverse':'monoteal')+'.svg';}
