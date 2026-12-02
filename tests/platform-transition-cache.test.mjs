import {test} from 'node:test';import assert from 'node:assert/strict';
import {createDefaultSiteTheme,BRAND_COLORS} from '../packages/shared-types/brand-theme.ts';
import {rememberSiteVisuals,readSiteVisuals,primeSiteVisuals} from '../apps/web/src/styles/site-visual-cache.ts';
import {loadingLogoUrl,loadingSymbolSetting} from '../apps/web/src/styles/site-logos.ts';
import {readFileSync} from 'node:fs';
test('direct game, session and room entries prime the persisted platform visuals before React',()=>{
 const storageDescriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage'),docDescriptor=Object.getOwnPropertyDescriptor(globalThis,'document');const items=new Map(),vars=new Map();
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>items.get(k)||null,setItem:(k,v)=>items.set(k,v)}});
 Object.defineProperty(globalThis,'document',{configurable:true,value:{documentElement:{style:{setProperty:(k,v)=>vars.set(k,v)}}}});
 try{const registered=JSON.parse(readFileSync('packages/core/game-registry/manifest.json'));for(const background of Object.values(BRAND_COLORS)){
  const theme={...createDefaultSiteTheme(),background};theme.roles.headerBackground={mode:'manual',color:BRAND_COLORS.lime};const loadingLogo=loadingSymbolSetting('monoivory');rememberSiteVisuals({theme,logoUrl:'/brand/2026/logos/logo-primary-reverse.svg',loadingLogo});const before=JSON.stringify([...items]);
  for(const path of [...registered.flatMap(g=>[g.playPath,g.adminPath]),'/play/future-game','/sessions/example','/games/future-game/rooms/join']){vars.clear();primeSiteVisuals(path);assert.equal(vars.get('--color-background'),background,path);assert.equal(vars.get('--theme-header-bg'),BRAND_COLORS.lime);const cached=readSiteVisuals();assert.equal(loadingLogoUrl(cached.loadingLogo,cached.theme.background),'/brand/2026/logos/logo-compactdie-monoivory.svg');assert.equal(JSON.stringify([...items]),before);}
 }}finally{if(storageDescriptor)Object.defineProperty(globalThis,'localStorage',storageDescriptor);else delete globalThis.localStorage;if(docDescriptor)Object.defineProperty(globalThis,'document',docDescriptor);else delete globalThis.document;}
});
