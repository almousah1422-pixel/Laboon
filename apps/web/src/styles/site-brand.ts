import {createDefaultSiteTheme,siteThemeCssVars,THEME_ROLE_META,contrast,type SiteTheme,type ThemeRole} from '../../../../packages/shared-types/brand-theme.ts';
// This presentation adapter never changes stored themes or the shared game theme.
export const siteBrand={petrol:'#123B3A',ivory:'#F3EDE1',sand:'#D9C39A',coral:'#F27A5E',lime:'#D9F36A'} as const;
export function isGameSurface(path:string){return /^\/(play|sessions)(\/|$)/.test(path)||/\/rooms?(\/|$)/.test(path)||(/^\/admin\/games\/[^/]+\/content(?:\/|$)/.test(path)&&!/^\/admin\/games\/addadha\/content\/?$/.test(path));}
export function siteBrandVars(input?:SiteTheme){
 const theme=input||createDefaultSiteTheme();const vars=siteThemeCssVars(theme);
 if(theme.background===siteBrand.ivory){
  const defaults:Partial<Record<ThemeRole,string>>={headerBackground:siteBrand.ivory,headerText:siteBrand.petrol,footerBackground:siteBrand.petrol,footerText:siteBrand.ivory,primaryButtonBackground:siteBrand.lime,primaryButtonText:siteBrand.petrol,cardBorder:siteBrand.sand,fieldBorder:siteBrand.petrol,decoration:siteBrand.sand};
  for(const [role,color] of Object.entries(defaults))if(theme.roles[role as ThemeRole].mode==='auto')vars[THEME_ROLE_META[role as ThemeRole].variable]=color;
  // Automatic text follows the actual background, including manual background roles.
  for(const [fg,bg] of [['headerText','headerBackground'],['footerText','footerBackground'],['primaryButtonText','primaryButtonBackground']] as const)if(theme.roles[fg].mode==='auto'){const background=vars[THEME_ROLE_META[bg].variable];vars[THEME_ROLE_META[fg].variable]=contrast(background,siteBrand.petrol)>=contrast(background,siteBrand.ivory)?siteBrand.petrol:siteBrand.ivory;}
  vars['--color-border']=vars['--theme-card-border'];vars['--color-action']=vars['--theme-primary-bg'];vars['--color-action-text']=vars['--theme-primary-text'];
 }
 // Reuse the persisted role: auto follows the site, manual is independent.
 const header=headerBackground(theme);
 vars['--theme-header-bg']=header;
 // Header controls always stay readable; stored advanced text preferences are preserved.
 vars['--theme-header-text']=contrast(header,siteBrand.petrol)>=contrast(header,siteBrand.ivory)?siteBrand.petrol:siteBrand.ivory;
 vars['--theme-decoration-text']=contrast(vars['--theme-decoration'],siteBrand.petrol)>=contrast(vars['--theme-decoration'],siteBrand.ivory)?siteBrand.petrol:siteBrand.ivory;
 return vars;
}
export function headerBackground(theme:SiteTheme){return theme.roles.headerBackground.mode==='manual'&&theme.roles.headerBackground.color?theme.roles.headerBackground.color:theme.background;}
export function officialLogo(background:string){return '/brand/2026/logos/logo-horizontal-'+(contrast(background,siteBrand.ivory)>contrast(background,siteBrand.petrol)?'reverse':'color')+'.svg';}
export function siteFooterPresentation(theme:SiteTheme,logoUrl:string|null){const vars=siteBrandVars(theme);const background=vars['--theme-footer-bg'];if(theme.roles.footerText.mode==='auto')vars['--theme-footer-text']=contrast(background,siteBrand.petrol)>=contrast(background,siteBrand.ivory)?siteBrand.petrol:siteBrand.ivory;return{vars,logoUrl:logoUrl||officialLogo(background)};}
