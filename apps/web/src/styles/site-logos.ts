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
export const LOADING_SYMBOLS=[
 {id:'color',label:'بترولي بمعينات ليمونية'},
 {id:'reverse',label:'ليموني بمعينات بترولية'},
 {id:'monoteal',label:'بترولي بمعينات شفافة'},
 {id:'monoivory',label:'عاجي بمعينات شفافة'},
 {id:'monoblack',label:'أسود بمعينات شفافة'}
] as const;
export type LoadingSymbolVariant=typeof LOADING_SYMBOLS[number]['id'];
export const loadingSymbolAsset=(id:LoadingSymbolVariant)=>'/brand/2026/logos/logo-compactdie-'+id+'.svg';
// Original hosted assets use the existing HTTPS image setting; no schema or backend changes.
export function loadingSymbolSetting(id:LoadingSymbolVariant):SiteLoadingLogo{return{mode:'custom',variant:null,url:'https://laboon-dev-dmm-2026.web.app'+loadingSymbolAsset(id)};}
export function selectedLoadingSymbol(value:SiteLoadingLogo|undefined):LoadingSymbolVariant|null{
 if(value?.mode==='official'&&value.variant==='compactdie-color')return 'color';
 if(value?.mode!=='custom'||!value.url)return null;
 try{const url=new URL(value.url);if(url.protocol!=='https:'||url.username||url.password||!['laboon-dev-dmm-2026.web.app','laboon-dev-dmm-2026.firebaseapp.com'].includes(url.hostname))return null;return LOADING_SYMBOLS.find(item=>url.pathname===loadingSymbolAsset(item.id)&&!url.search&&!url.hash)?.id||null;}catch{return null;}
}
export function loadingLogoUrl(value:SiteLoadingLogo|undefined,background:string){const selected=selectedLoadingSymbol(value);return selected?loadingSymbolAsset(selected):loadingSymbolAsset(contrast(background,'#F3EDE1')>contrast(background,'#123B3A')?'reverse':'monoteal');}
