import {isGameSurface} from '../styles/site-brand';
import {environment} from '../../../../packages/core/firebase';
import {useEffect,useState} from 'react';
import {useLocation} from 'react-router';
import {getPublicSeoSettings} from '../../../../packages/core/seo';
import {getPublicGame} from '../../../../packages/core/game-registry/service';
import {games} from '../../../../packages/core/game-registry';
import {useSiteContent} from '../app/SiteContentProvider';
import type {SeoEntry,SeoPageKey} from '../../../../packages/shared-types/seo';

const paths:Record<string,SeoPageKey>={'/':'home','/about':'about','/games':'games','/subscribe':'subscribe','/faq':'faq','/privacy':'privacy'};
const defaultTitle='لعبون | للّعب جمعة';
const defaultDescription='اكتشف ألعابًا ومسابقات عربية تجمع الأهل والأصدقاء في تجارب لعب ممتعة.';
const normalizePath=(value:string)=>value.endsWith('/')?value.slice(0,-1):value;

function meta(selector:string,attrs:Record<string,string>,content:string){
 let element=document.head.querySelector<HTMLMetaElement>(selector);
 if(!element){element=document.createElement('meta');for(const [key,value] of Object.entries(attrs))element.setAttribute(key,value);document.head.append(element);}
 element.content=content;
}
function link(rel:string,href:string|null){
 let element=document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
 if(!href){element?.remove();return;}
 if(!element){element=document.createElement('link');element.rel=rel;document.head.append(element);}
 element.href=href;
}
function jsonld(value:unknown){
 let element=document.getElementById('laboon-jsonld') as HTMLScriptElement|null;
 if(!element){element=document.createElement('script');element.id='laboon-jsonld';element.type='application/ld+json';document.head.append(element);}
 element.textContent=JSON.stringify(value);
}

export function SeoHead(){
 const {pathname}=useLocation();
 const {content}=useSiteContent();
 const hiddenKey=JSON.stringify(content?.hiddenSections||[]);
 const [seoTick,setSeoTick]=useState(0);
 useEffect(()=>{const timer=window.setInterval(()=>{if(!document.hidden)setSeoTick(n=>n+1);},60_000);return()=>clearInterval(timer);},[]);
 useEffect(()=>{
  let active=true;
  void (async()=>{
   const privatePath=/^\/(admin|account|my-games|sessions|play|activate|auth)(\/|$)/.test(pathname)
    ||/\/rooms?(\/|$)/.test(pathname);
   const root=document.documentElement;
   root.lang='ar';root.dir='rtl';
   try{
    const {settings}=await getPublicSeoSettings();
    if(!active)return;
    root.lang=settings.language||'ar';root.dir=root.lang.startsWith('ar')?'rtl':'ltr';
    const configuredPage=Object.entries(settings.pages).find(([,value])=>normalizePath(value.slug)===normalizePath(pathname))?.[0] as SeoPageKey|undefined;
    const pageKey=paths[pathname]||configuredPage;
    let entry:SeoEntry|undefined=pageKey?settings.pages[pageKey]:undefined;
    let game:any=null;
    const gameSuffix=pathname.startsWith('/games/')?pathname.slice('/games/'.length):'';
    const route=gameSuffix&&!gameSuffix.includes('/')?gameSuffix:null;
    const configuredGame=Object.entries(settings.games).find(([,value])=>normalizePath(value.slug)===normalizePath(pathname))?.[0];
    if(route||configuredGame){
     const token=decodeURIComponent(route||'');
     const id=configuredGame||games.find(item=>item.id===token)?.id||Object.entries(settings.games).find(([,value])=>value.slug.replace(/^\//,'')===`games/${token}`)?.[0];
     if(id){
      game=await getPublicGame(id).catch(()=>null);
      entry=settings.games[id]||{title:`${game?.name||id} | ${settings.siteName}`,description:game?.description||'',slug:`/games/${id}`,canonical:'',image:game?.imageUrl||null,imageAlt:game?.name||'',keywords:'',indexable:true};
     }
    }
    const visiblePublicGame=!!game&&!content?.hiddenSections.includes('games');
    const title=settings.seoEnabled?(entry?.title||settings.title):defaultTitle;
    const description=settings.seoEnabled?(entry?.description||settings.description):defaultDescription;
    const candidate=entry?.canonical&&settings.canonical&&new URL(entry.canonical).origin===new URL(settings.canonical).origin?entry.canonical:null;
    const currentUrl=settings.seoEnabled&&!privatePath&&(!!entry||!!game)&&settings.canonical?(candidate||new URL(entry?.slug||pathname,settings.canonical).href):null;
    document.title=title;
    meta('meta[name="description"]',{name:'description'},description);
    const hidden=pageKey==='home'?'hero':pageKey==='games'?'games':pageKey==='subscribe'?'purchase':pageKey||'';
    const unknownRoute=!pageKey&&!game&&!privatePath;
    const hiddenPage=!!(hidden&&content?.hiddenSections.includes(hidden as never));
    const canIndex=settings.seoEnabled&&!environment.preventIndexing&&!!settings.canonical&&!privatePath&&!unknownRoute&&!hiddenPage&&(!game||visiblePublicGame)&&entry?.indexable!==false;
    meta('meta[name="robots"]',{name:'robots'},settings.allowIndexing&&canIndex?'index,follow':'noindex,nofollow');
    link('canonical',currentUrl);
    meta('meta[property="og:type"]',{'property':'og:type'},'website');
    meta('meta[property="og:site_name"]',{'property':'og:site_name'},settings.siteName);
    meta('meta[property="og:title"]',{'property':'og:title'},title);
    meta('meta[property="og:description"]',{'property':'og:description'},description);
    const image=(settings.seoEnabled?(entry?.image||settings.ogImage):null)||(!isGameSurface(pathname)?new URL('/brand/2026/logos/logo-primary-color.png',location.origin).href:null);
    if(image)meta('meta[property="og:image"]',{'property':'og:image'},image);else document.head.querySelector('meta[property="og:image"]')?.remove();
    meta('meta[name="twitter:card"]',{name:'twitter:card'},image?'summary_large_image':'summary');
    meta('meta[name="twitter:title"]',{name:'twitter:title'},title);
    meta('meta[name="twitter:description"]',{name:'twitter:description'},description);
    link('icon',(settings.seoEnabled?settings.favicon:null)||(!isGameSurface(pathname)?'/brand/2026/logos/logo-compactdie-color.svg':null));
    if(settings.seoEnabled&&settings.googleVerification)meta('meta[name="google-site-verification"]',{name:'google-site-verification'},settings.googleVerification);
    else document.head.querySelector('meta[name="google-site-verification"]')?.remove();
    const canonicalBase=settings.seoEnabled&&settings.canonical?settings.canonical:undefined;
    const graph:any[]=settings.seoEnabled&&!privatePath?[
     {'@type':'Organization','name':settings.siteName,'alternateName':settings.englishName,...(canonicalBase?{url:canonicalBase}:{})},
     {'@type':'WebSite','name':settings.siteName,'alternateName':settings.englishName,...(canonicalBase?{url:canonicalBase}:{})}
    ]:[];
    if(settings.seoEnabled&&game&&visiblePublicGame){
     graph.push({'@type':'SoftwareApplication','name':game.name,'description':description||game.description,'image':entry?.image||game.imageUrl||undefined,'operatingSystem':'Web browser','applicationCategory':'GameApplication'});
     if(currentUrl)graph.push({'@type':'BreadcrumbList','itemListElement':[
      {'@type':'ListItem','position':1,'name':'الرئيسية','item':canonicalBase},
      {'@type':'ListItem','position':2,'name':'ألعاب لعبون','item':new URL('/games',canonicalBase).href},
      {'@type':'ListItem','position':3,'name':game.name,'item':currentUrl}
     ]});
    }
    document.querySelectorAll('script[type="application/ld+json"]:not(#laboon-jsonld)').forEach(e=>e.remove());
    if(graph.length)jsonld({'@context':'https://schema.org','@graph':graph});else document.getElementById('laboon-jsonld')?.remove();
    const optional=(selector:string,attrs:Record<string,string>,value:string|null)=>{if(value)meta(selector,attrs,value);else document.head.querySelector(selector)?.remove();};
    optional('meta[property="og:url"]',{property:'og:url'},currentUrl);
    optional('meta[property="og:image:alt"]',{property:'og:image:alt'},image?(entry?.imageAlt||settings.siteName):null);
    optional('meta[name="twitter:image"]',{name:'twitter:image'},image);
    optional('meta[name="twitter:image:alt"]',{name:'twitter:image:alt'},image?(entry?.imageAlt||settings.siteName):null);
    meta('meta[property="og:locale"]',{property:'og:locale'},settings.language==='ar'?'ar_SA':settings.language);
   }catch{
    if(!active)return;
    document.title=defaultTitle;
    meta('meta[name="description"]',{name:'description'},defaultDescription);
    meta('meta[name="robots"]',{name:'robots'},'noindex,nofollow');
    link('canonical',null);link('icon',!isGameSurface(pathname)?'/brand/2026/logos/logo-compactdie-color.svg':null);
    document.querySelectorAll('meta[property^="og:"],meta[name^="twitter:"],script[type="application/ld+json"]').forEach(e=>e.remove());
    document.head.querySelector('meta[name="google-site-verification"]')?.remove();
   }
  })();
  return()=>{active=false;};
 },[pathname,hiddenKey,seoTick]);
 return null;
}
