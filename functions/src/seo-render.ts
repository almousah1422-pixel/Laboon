import type {SeoSettings,SeoEntry} from '../../packages/shared-types/seo.js' with {"resolution-mode":"import"};
export const privateSeoPath=(path:string)=>/^\/(admin|account|my-games|sessions|play|activate|auth)(\/|$)/.test(path)||/\/rooms?(\/|$)/.test(path);
const norm=(path:string)=>path==='/'?'/':path.replace(/\/$/,'');
const escape=(value:string)=>value.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export type SeoGame={id:string;name:string;description:string;imageUrl?:string|null;visible:boolean};
export function seoModel(settings:SeoSettings,path:string,hidden:string[],games:SeoGame[],preventIndexing:boolean){
 const fixed:Record<string,string>={'/':'home','/about':'about','/games':'games','/subscribe':'subscribe','/faq':'faq','/privacy':'privacy'};
 const pageKey=fixed[norm(path)]||Object.entries(settings.pages).find(([,e])=>norm(e.slug)===norm(path))?.[0];
 const page=pageKey?settings.pages[pageKey as keyof typeof settings.pages]:undefined;
 const game=games.find(g=>norm(path)===`/games/${g.id}`||norm(settings.games[g.id]?.slug||'')===norm(path));
 const gameEntry:SeoEntry|undefined=game?(settings.games[game.id]||{title:`${game.name} | ${settings.siteName}`,description:game.description,slug:`/games/${game.id}`,canonical:'',image:game.imageUrl||null,imageAlt:game.name,keywords:'',indexable:true}):undefined;
 const entry=page||gameEntry;
 const hiddenKey=pageKey==='home'?'hero':pageKey==='subscribe'?'purchase':pageKey;
 const publicPage=!privateSeoPath(path)&&!!entry&&!(hiddenKey&&hidden.includes(hiddenKey))&&(!game||game.visible&&!hidden.includes('games'));
 const active=settings.seoEnabled&&publicPage;
 const title=active?(entry.title||settings.title):'لعبون | للّعب جمعة';
 const description=active?(entry.description||settings.description):'اكتشف ألعابًا ومسابقات عربية تجمع الأهل والأصدقاء في تجارب لعب ممتعة.';
 let canonical:string|null=null;
 if(active&&settings.canonical){const candidate=entry.canonical||new URL(entry.slug,settings.canonical).href;const url=new URL(candidate);if(url.origin===new URL(settings.canonical).origin&&!privateSeoPath(url.pathname))canonical=url.href;}
 const indexable=active&&settings.allowIndexing&&!preventIndexing&&entry.indexable&&!!canonical;
 const image=active?(entry.image||settings.ogImage):null;
 const graph:unknown[]=active?[
  {'@type':'Organization',name:settings.siteName,alternateName:settings.englishName,...(settings.canonical?{url:settings.canonical}:{})},
  {'@type':'WebSite',name:settings.siteName,alternateName:settings.englishName,inLanguage:settings.language,...(settings.canonical?{url:settings.canonical}:{})}
 ]:[];
 if(active&&game)graph.push({'@type':'SoftwareApplication',name:game.name,description,image:image||undefined,url:canonical||undefined,operatingSystem:'Web browser',applicationCategory:'GameApplication'});
 return {active,title,description,canonical,indexable,image,imageAlt:active?(entry.imageAlt||settings.siteName):'',graph};
}
export function renderSeoHtml(shell:string,settings:SeoSettings,path:string,hidden:string[],games:SeoGame[],preventIndexing:boolean){
 const m=seoModel(settings,path,hidden,games,preventIndexing);
 let html=shell.replace(/<title>[\s\S]*?<\/title>/gi,'').replace(/<meta\b[^>]*(?:name=["'](?:description|robots|twitter:[^"']+|google-site-verification)["']|property=["']og:[^"']+["'])[^>]*>/gi,'').replace(/<link\b[^>]*rel=["'](?:canonical|icon)["'][^>]*>/gi,'').replace(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi,'');
 const tags=[`<title>${escape(m.title)}</title>`];
 const meta=(name:string,value:string,property=false)=>tags.push(`<meta ${property?'property':'name'}="${name}" content="${escape(value)}"/>`);
 meta('description',m.description);meta('robots',m.indexable?'index,follow':'noindex,nofollow');
 meta('og:type','website',true);meta('og:site_name',m.active?settings.siteName:'لعبون',true);meta('og:title',m.title,true);meta('og:description',m.description,true);meta('og:locale',settings.language==='ar'?'ar_SA':settings.language,true);
 meta('twitter:card',m.image?'summary_large_image':'summary');meta('twitter:title',m.title);meta('twitter:description',m.description);
 if(m.canonical){tags.push(`<link rel="canonical" href="${escape(m.canonical)}"/>`);meta('og:url',m.canonical,true);}
 if(m.image){meta('og:image',m.image,true);meta('og:image:alt',m.imageAlt,true);meta('twitter:image',m.image);meta('twitter:image:alt',m.imageAlt);}
 if(m.active&&settings.favicon)tags.push(`<link rel="icon" href="${escape(settings.favicon)}"/>`);
 if(m.active&&settings.googleVerification)meta('google-site-verification',settings.googleVerification);
 if(m.graph.length)tags.push(`<script id="laboon-jsonld" type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@graph':m.graph}).replaceAll('<','\\u003c')}</script>`);
 html=html.replace('</head>',tags.join('')+'</head>');return html;
}
