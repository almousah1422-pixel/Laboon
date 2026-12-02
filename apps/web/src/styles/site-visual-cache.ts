import {createDefaultSiteTheme,normalizeSiteTheme,siteThemeCssVars,type SiteTheme} from '../../../../packages/shared-types/brand-theme.ts';
import type {SiteContent,SiteLoadingLogo} from '../../../../packages/shared-types/site-content';
import {automaticLoadingLogo} from './site-logos.ts';
const key='laboon:site-visual:v2';
export function readSiteVisuals():{theme:SiteTheme;logoUrl:string|null;loadingLogo:SiteLoadingLogo}{try{const raw=JSON.parse(localStorage.getItem(key)||'null');if(raw&&typeof raw==='object')return{theme:normalizeSiteTheme(raw.theme),logoUrl:typeof raw.logoUrl==='string'?raw.logoUrl:null,loadingLogo:raw.loadingLogo?.mode==='official'||raw.loadingLogo?.mode==='custom'?raw.loadingLogo:automaticLoadingLogo};}catch{}return{theme:createDefaultSiteTheme(),logoUrl:null,loadingLogo:automaticLoadingLogo};}
export function rememberSiteVisuals(content:SiteContent){try{localStorage.setItem(key,JSON.stringify({theme:content.theme,logoUrl:content.logoUrl,loadingLogo:content.loadingLogo||automaticLoadingLogo}));}catch{}}
// Run before React mounts. Only visual preferences are cached; no account data.
export function primeSiteVisuals(path:string){if(/^\/(play|sessions)(\/|$)/.test(path)||/\/rooms?(\/|$)/.test(path)||/^\/admin\/games\/[^/]+\/content(?:\/|$)/.test(path))return;const vars=siteThemeCssVars(readSiteVisuals().theme);for(const [k,v]of Object.entries(vars))document.documentElement.style.setProperty(k,v);}
