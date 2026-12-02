import {test} from 'node:test';import assert from 'node:assert/strict';
import {BRAND_COLORS,createDefaultSiteTheme,contrast} from '../packages/shared-types/brand-theme.ts';
import {siteFooterPresentation,officialLogo,siteBrandVars} from '../apps/web/src/styles/site-brand.ts';
test('one footer presentation honors every saved background independently of the page background',()=>{
 for(const background of Object.values(BRAND_COLORS))for(const footerBackground of Object.values(BRAND_COLORS)){
  const theme={...createDefaultSiteTheme(),background};theme.roles.footerBackground={mode:'manual',color:footerBackground};const before=JSON.stringify(theme),p=siteFooterPresentation(theme,null);
  assert.equal(p.vars['--theme-footer-bg'],footerBackground);assert.ok(contrast(p.vars['--theme-footer-text'],footerBackground)>=4.5);assert.equal(p.logoUrl,officialLogo(footerBackground));assert.equal(JSON.stringify(theme),before);
  const original=siteBrandVars(theme);for(const key of Object.keys(original))if(key!=='--theme-footer-text')assert.equal(p.vars[key],original[key]);
 }
});
test('footer defaults preserve the external petrol footer and saved text and logo choices',()=>{
 const theme=createDefaultSiteTheme();const automatic=siteFooterPresentation(theme,null);assert.equal(automatic.vars['--theme-footer-bg'],BRAND_COLORS.petrol);assert.equal(automatic.vars['--theme-footer-text'],BRAND_COLORS.ivory);
 theme.roles.footerText={mode:'manual',color:BRAND_COLORS.lime};for(const url of ['/brand/2026/logos/logo-primary-reverse.svg','https://example.test/custom.png']){const p=siteFooterPresentation(theme,url);assert.equal(p.vars['--theme-footer-text'],BRAND_COLORS.lime);assert.equal(p.logoUrl,url);}
});
