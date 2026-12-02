import type {CSSProperties} from 'react';
import {Link} from 'react-router';
import type {SiteContent} from '../../../../packages/shared-types/site-content';
import type {SiteTheme} from '../../../../packages/shared-types/brand-theme';
import {brand} from '../../../../packages/design-system/brand';
import {BrandLogo} from './BrandMarks';
import {siteFooterPresentation} from '../styles/site-brand';
import {identifySiteLogo} from '../styles/site-logos';

type SupportLink={label:string;url:string|null;hidden?:boolean};
function socialKind(link:SupportLink){const text=`${link.label} ${link.url||''}`.toLowerCase();if(text.includes('instagram')||text.includes('إنست')||text.includes('انست'))return 'instagram';if(text.includes('tiktok')||text.includes('تيك'))return 'tiktok';if(text.includes('whatsapp')||text.includes('wa.me')||text.includes('واتس'))return 'whatsapp';return 'link';}
function SocialGlyph({kind}:{kind:string}){if(kind==='instagram')return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle className="social-dot" cx="17.6" cy="6.7" r=".8"/></svg>;if(kind==='tiktok')return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3v11.1a4.1 4.1 0 1 1-3.2-4V7a7.1 7.1 0 1 0 6.1 7V9.1a8.1 8.1 0 0 0 4.1 1.1V6.8A4.6 4.6 0 0 1 16.4 3H14Z"/></svg>;if(kind==='whatsapp')return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.2 11.8a8.2 8.2 0 0 1-12.1 7.1L3.5 20l1.2-4.4a8.2 8.2 0 1 1 15.5-3.8Z"/><path d="M8.5 8.2c.3-.6.7-.6 1-.6h.5l1.1 2.5-.8 1c.6 1.3 1.6 2.3 3 2.9l.9-.9 2.5 1.2v.5c0 .4-.1.8-.6 1-1 .5-2.4.2-4.4-.9-2.2-1.2-3.6-3-4-4.5-.3-1 .1-1.8.8-2.2Z"/></svg>;return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13.5a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.7 1.7"/><path d="M14 10.5a4.5 4.5 0 0 0-6.4 0l-3 3A4.5 4.5 0 0 0 11 19.9l1.7-1.7"/></svg>;}
function SocialLink({link,index}:{link:SupportLink;index:number}){const kind=socialKind(link);const label=link.label||'تواصل معنا';const className=`social-icon social-icon--${kind} social-icon--tone-${index%3}`;return link.url?<a className={className} href={link.url} target="_blank" rel="noopener noreferrer" aria-label={label} title={label}><SocialGlyph kind={kind}/></a>:<span className={`${className} social-icon--disabled`} role="img" aria-label={`${label} قريبًا`} title={`${label} قريبًا`}><SocialGlyph kind={kind}/></span>;}

export function SiteFooter({content,theme,logoUrl}:{content:SiteContent|null;theme:SiteTheme;logoUrl:string|null}){
 const presentation=siteFooterPresentation(theme,logoUrl);
 return <footer className="site-footer" style={presentation.vars as CSSProperties}><div className="footer-brand"><BrandLogo src={presentation.logoUrl} alt={content?.name||brand.logoAlt} official={!logoUrl||!!identifySiteLogo(logoUrl)}/><span>{content?content.tagline:brand.tagline}</span></div><div className="footer-community"><nav className="social-links" aria-label="حسابات التواصل الاجتماعي">{content?.supportLinks.filter(link=>!link.hidden).map((link,index)=><SocialLink key={`${link.label}-${index}`} link={link} index={index}/>)}</nav><nav className="footer-links" aria-label="روابط التذييل">{!content?.hiddenSections.includes('faq')&&<Link to="/faq">الأسئلة الشائعة</Link>}{!content?.hiddenSections.includes('privacy')&&<Link to="/privacy">سياسة الخصوصية</Link>}</nav></div><div className="footer-rights"><span>© {new Date().getFullYear()} {content?.name||brand.name}، جميع الحقوق محفوظة.</span>{content?.footerText&&<span>{content.footerText}</span>}</div></footer>;
}
