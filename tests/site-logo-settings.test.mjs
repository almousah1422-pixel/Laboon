import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {stripTypeScriptTypes} from 'node:module';
import {BRAND_COLORS,createDefaultSiteTheme,resolveSiteTheme,contrast,normalizeSiteTheme} from '../packages/shared-types/brand-theme.ts';
import {SITE_LOGOS,logoAsset,loadingLogoUrl,identifySiteLogo,headerLogoUrl,LOADING_SYMBOLS,loadingSymbolAsset,loadingSymbolSetting,selectedLoadingSymbol} from '../apps/web/src/styles/site-logos.ts';
import {siteBrandVars,isGameSurface} from '../apps/web/src/styles/site-brand.ts';
// Exercise the production validator/defaults without SDK initialization or a build dependency.
const source=readFileSync('functions/src/site-content-service.ts','utf8');const validation=source.slice(source.indexOf('export const defaultSiteContent:'),source.indexOf('// Projected content only'));
const registry=JSON.parse(readFileSync('packages/core/game-registry/manifest.json','utf8'));
const code=stripTypeScriptTypes('class HttpsError extends Error{};const registry='+JSON.stringify(registry)+';\n'+validation);
const {validateSiteContent,defaultSiteContent}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));

test('the fifth color persists without changing any of the four existing shared automatic themes',()=>{assert.equal(BRAND_COLORS.sand,'#D9C39A');const old=JSON.parse(readFileSync('tests/fixtures/legacy-brand-themes.json'));for(const [background,expected]of Object.entries(old))assert.deepEqual(resolveSiteTheme({...createDefaultSiteTheme(),background}),expected);const selected={...createDefaultSiteTheme(),background:BRAND_COLORS.sand};assert.equal(normalizeSiteTheme(selected).background,BRAND_COLORS.sand);assert.equal(validateSiteContent({...defaultSiteContent,theme:selected}).theme.background,BRAND_COLORS.sand);assert.equal(createDefaultSiteTheme().background,BRAND_COLORS.ivory);});
test('the six original variants can be saved and recognized as site or independent loading choices',()=>{assert.equal(SITE_LOGOS.length,6);for(const variant of SITE_LOGOS){const url=logoAsset(variant.id);assert.ok(readFileSync('apps/web/public'+url).length);assert.equal(identifySiteLogo(url),variant.id);const content=validateSiteContent({...defaultSiteContent,logoUrl:url,loadingLogo:{mode:'official',variant:variant.id,url:null}});assert.equal(content.logoUrl,url);assert.equal(content.loadingLogo.variant,variant.id);for(const background of Object.values(BRAND_COLORS))assert.equal(loadingLogoUrl(content.loadingLogo,background),variant.id==='compactdie-color'?loadingSymbolAsset('color'):loadingLogoUrl(undefined,background));}});
test('all 180 background/header/logo combinations persist independently and keep header controls readable',()=>{
 let combinations=0;
 for(const background of Object.values(BRAND_COLORS))for(const header of [null,...Object.values(BRAND_COLORS)])for(const variant of SITE_LOGOS){
  const theme={...createDefaultSiteTheme(),background};theme.roles.headerBackground=header?{mode:'manual',color:header}:{mode:'auto',color:null};
  // Even an old manual text setting must not make the header unreadable.
  theme.roles.headerText={mode:'manual',color:header||background};
  const input={...defaultSiteContent,theme,logoUrl:logoAsset(variant.id),loadingLogo:{mode:'custom',variant:null,url:'https://example.test/legacy.png'}};
  const before=JSON.stringify(input),saved=validateSiteContent(JSON.parse(before)),vars=siteBrandVars(saved.theme);
  assert.equal(vars['--theme-header-bg'],header||background);assert.equal(vars['--color-background'],background);
  assert.ok(contrast(vars['--theme-header-text'],vars['--theme-header-bg'])>=4.5);
  assert.equal(headerLogoUrl(saved.logoUrl),logoAsset(variant.id));
  assert.equal(loadingLogoUrl(saved.loadingLogo,background),'/brand/2026/logos/logo-compactdie-'+(background===BRAND_COLORS.petrol?'reverse':'monoteal')+'.svg');
  assert.deepEqual(saved.theme,normalizeSiteTheme(JSON.parse(JSON.stringify(saved.theme))));assert.equal(saved.loadingLogo.url,input.loadingLogo.url);
  assert.equal(JSON.stringify(input),before);combinations++;
 }
 assert.equal(combinations,180);
 for(const background of Object.values(BRAND_COLORS))assert.equal(headerLogoUrl(null),logoAsset('horizontal-color'));
 assert.equal(headerLogoUrl('https://example.test/custom.png'),'https://example.test/custom.png');
});
test('loading uses the exact original two symbols, independent of legacy manual preferences',()=>{
 const petrol='/brand/2026/logos/logo-compactdie-monoteal.svg',lime='/brand/2026/logos/logo-compactdie-reverse.svg';
 assert.match(readFileSync('apps/web/public'+petrol,'utf8'),/fill: #123b3a/);assert.match(readFileSync('apps/web/public'+lime,'utf8'),/fill: #d9f36a/);
 for(const background of Object.values(BRAND_COLORS))for(const value of [undefined,{mode:'official',variant:'primary-color',url:null},{mode:'custom',variant:null,url:'https://example.test/old.png'}])assert.equal(loadingLogoUrl(value,background),background===BRAND_COLORS.petrol?lime:petrol);
});
test('invalid logo configurations and arbitrary local asset paths fail closed; legacy documents are not rewritten',()=>{for(const loadingLogo of [{mode:'official',variant:'invented',url:null},{mode:'custom',variant:null,url:'javascript:alert(1)'},{mode:'auto',variant:'primary-color',url:null},{mode:'custom',variant:null,url:'https://user:pass@example.test/x.png'},{mode:'custom',variant:null,url:null}])assert.throws(()=>validateSiteContent({...defaultSiteContent,loadingLogo}));assert.throws(()=>validateSiteContent({...defaultSiteContent,logoUrl:'/brand/2026/logos/unapproved.svg'}));const old=JSON.stringify(defaultSiteContent);assert.equal(Object.hasOwn(validateSiteContent(defaultSiteContent),'loadingLogo'),false);assert.equal(JSON.stringify(defaultSiteContent),old);for(const p of ['/play/secret-hitler','/games/secret-hitler/rooms/join','/admin/games/secret-hitler/content'])assert.equal(isGameSurface(p),true);});

test('all five original symbol choices persist independently across backgrounds and header settings',()=>{
 assert.equal(LOADING_SYMBOLS.length,5);
 for(const symbol of LOADING_SYMBOLS){
  const path=loadingSymbolAsset(symbol.id);assert.ok(readFileSync('apps/web/public'+path).length);
  for(const background of Object.values(BRAND_COLORS))for(const header of Object.values(BRAND_COLORS)){
   const theme={...createDefaultSiteTheme(),background};theme.roles.headerBackground={mode:'manual',color:header};
   const choice=loadingSymbolSetting(symbol.id),before=JSON.stringify(choice),saved=validateSiteContent({...defaultSiteContent,theme,logoUrl:logoAsset('primary-reverse'),loadingLogo:choice});
   assert.equal(selectedLoadingSymbol(saved.loadingLogo),symbol.id);assert.equal(loadingLogoUrl(saved.loadingLogo,background),path);
   assert.equal(JSON.stringify(choice),before);assert.deepEqual(saved.theme,theme);assert.equal(saved.logoUrl,logoAsset('primary-reverse'));
  }
 }
 for(const value of [{mode:'custom',url:'https://example.test/brand/2026/logos/logo-compactdie-color.svg'},{mode:'custom',url:'https://user:pass@laboon-dev-dmm-2026.web.app/brand/2026/logos/logo-compactdie-color.svg'},{mode:'custom',url:'javascript:alert(1)'},{mode:'official',variant:'primary-color'}])assert.equal(selectedLoadingSymbol(value),null);
});
