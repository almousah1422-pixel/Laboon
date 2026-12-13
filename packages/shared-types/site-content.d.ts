import type {SiteTheme} from './brand-theme';
export type HomeSection='hero'|'about'|'banners'|'featured'|'games'|'purchase'|'faq';
export type SiteLogoVariant='primary-color'|'horizontal-color'|'compactdie-color'|'primary-monoteal'|'primary-reverse'|'horizontal-monoivory';
export interface SiteLoadingLogo {mode:'auto'|'official'|'custom';variant:SiteLogoVariant|null;url:string|null}
export interface SiteContent {
  name:string;tagline:string;logoUrl:string|null;
  loadingLogo?:SiteLoadingLogo;
  heroEyebrow:string;heroTitle:string;heroDescription:string;heroButton:string;
  heroImageUrl:string|null;heroImageVisible:boolean;
  /** Public projection only; administrator storage retains original URLs. */
  heroImageWidth?:number;heroImageHeight?:number;heroImageSrcSet?:string;
  aboutTitle:string;aboutText:string;purchaseText:string;footerText:string;storeUrl:string|null;
  purchaseSteps:{title:string;description:string}[];purchaseInfoTitle:string;purchaseInfoText:string;purchaseInfoVisible:boolean;
  privacyTitle:string;privacyHtml:string;privacyOrganization:string;privacyEmail:string;privacyLastUpdated:string;
  bannerCornerStyle:'rounded'|'square';
  banners:{title:string;text:string;imageUrl:string|null;imageWidth?:number;imageHeight?:number;imageSrcSet?:string;href:string|null;buttonText?:string;buttonVisible?:boolean;hidden?:boolean}[];
  supportLinks:{label:string;url:string|null;hidden?:boolean}[];
  faq:{question:string;answer:string;hidden?:boolean}[];
  featuredGameIds:string[];sections:HomeSection[];
  hiddenSections:(HomeSection|'footer'|'privacy')[];
  theme:SiteTheme;
}
export interface SiteDocument {content:SiteContent;revision:number}
export interface SiteUpdate {content:SiteContent;expectedRevision:number;operationId:string}

