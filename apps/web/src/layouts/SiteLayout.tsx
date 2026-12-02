import {useEffect,useRef,useState,type CSSProperties,type ReactNode} from 'react';
import {Link,NavLink,useLocation} from 'react-router';
import {Button,LoadingLogoContext} from '../../../../packages/design-system';
import {brand} from '../../../../packages/design-system/brand';
import {useAuth} from '../app/AuthProvider';
import {useSiteContent} from '../app/SiteContentProvider';
import {SiteFooter} from '../components/SiteFooter';
import {SeoHead} from '../components/SeoHead';
import {ConnectionStatus} from '../components/ConnectionStatus';
import {BrandLogo,BrandMark} from '../components/BrandMarks';
import {isGameSurface,siteBrandVars} from '../styles/site-brand';
import {readSiteVisuals} from '../styles/site-visual-cache';
import {identifySiteLogo,loadingLogoUrl,headerLogoUrl} from '../styles/site-logos';
export function SiteLayout({children}:{children:ReactNode}){
 const [menuOpen,setMenuOpen]=useState(false);const auth=useAuth();const {content}=useSiteContent();const location=useLocation();const lastPath=useRef(location.pathname);const menuButton=useRef<HTMLButtonElement>(null);const mainRef=useRef<HTMLElement>(null);
 const modern=!isGameSurface(location.pathname);const cached=readSiteVisuals();const currentTheme=content?.theme||cached.theme;const visual=siteBrandVars(currentTheme);const configured=content?content.logoUrl:cached.logoUrl;const customLogo=configured&&configured!==brand.logoUrl?configured:null;
 const logoSrc=headerLogoUrl(customLogo);const logoOfficial=!customLogo||!!identifySiteLogo(customLogo);
 const loader=loadingLogoUrl(content?content.loadingLogo:cached.loadingLogo,currentTheme.background);
 useEffect(()=>{document.title=content?.name||brand.name;},[content?.name]);
 useEffect(()=>{if(lastPath.current!==location.pathname){setMenuOpen(false);window.scrollTo({top:0,behavior:'instant'});mainRef.current?.focus({preventScroll:true});lastPath.current=location.pathname;}},[location.pathname]);
 return <LoadingLogoContext.Provider value={loader}><><SeoHead/><ConnectionStatus/><a className="skip-link" href="#content">انتقل إلى المحتوى</a><div className="site-shell" data-platform-chrome="2026" data-site-brand={modern?'2026':undefined} style={{...(modern?visual:{}),'--platform-loading-bg':currentTheme.background} as CSSProperties}><header className="site-header" style={visual as CSSProperties}><Link className="brand-link" to="/" aria-label={`${content?.name||brand.name}، الرئيسية`}><BrandLogo src={logoSrc} alt={content?.name||brand.logoAlt} official={logoOfficial}/><span className="brand-tagline">{content?content.tagline:brand.tagline}</span></Link><nav id="site-navigation" className="site-nav" data-open={menuOpen} aria-label="القائمة الرئيسية" onKeyDown={event=>{if(event.key==='Escape'){setMenuOpen(false);menuButton.current?.focus();}}}><NavLink to="/" end>الرئيسية</NavLink>{!content?.hiddenSections.includes('about')&&<NavLink to="/about">عن لعبون</NavLink>}{!content?.hiddenSections.includes('games')&&<NavLink to="/games">ألعابنا</NavLink>}{!content?.hiddenSections.includes('purchase')&&<NavLink to="/subscribe">الاشتراك والتفعيل</NavLink>}</nav><div className="site-header-actions"><Link className="site-account-link" to={auth.status==='authenticated'?'/account':'/auth'}><BrandMark symbol={3} platform/><span>{auth.status==='authenticated'?'حسابي':'الدخول'}</span></Link><Button ref={menuButton} variant="secondary" className="mobile-menu-button" aria-controls="site-navigation" aria-expanded={menuOpen} onClick={()=>setMenuOpen(!menuOpen)}>{menuOpen?'إغلاق القائمة':'القائمة'}</Button></div></header><main id="content" ref={mainRef} tabIndex={-1}>{children}</main>{!content?.hiddenSections.includes('footer')&&<SiteFooter content={content} theme={currentTheme} logoUrl={customLogo}/>}</div></></LoadingLogoContext.Provider>;
}
