import {useEffect,useState} from 'react';
import {Alert,Button,Card,EmptyState,LinkButton,LoadingState} from '../../../../packages/design-system';
import {getPublicGame} from '../../../../packages/core/game-registry/service';
import {authError} from '../../../../packages/core/auth';
import type {PublicGame} from '../../../../packages/shared-types/games';
import {useSiteContent} from '../app/SiteContentProvider';
import {BrandMark} from '../components/BrandMarks';
import {GameCover} from '../components/GameCover';
import {BannerCarousel} from '../components/BannerCarousel';
function GameCards({items}:{items:PublicGame[]}){return <div className="subscription-grid">{items.map((game,index)=><Card key={game.id}><BrandMark symbol={([2,3,4,5,6,7,8,1] as const)[index%8]} className="card-brand-mark"/><GameCover src={game.coverImageUrl||game.imageUrl} alt={game.name}/><h3>{game.name}</h3>{game.description&&<p>{game.description}</p>}<div className="actions"><LinkButton to={`/games/${game.id}`}>تفاصيل اللعبة</LinkButton>{game.purchaseUrl&&<a className="ds-button ds-button--secondary" href={game.purchaseUrl} target="_blank" rel="noopener noreferrer">شراء الاشتراك</a>}</div></Card>)}</div>;}
export function HomePage(){
 const {content:c,error,refresh}=useSiteContent();const [featured,setFeatured]=useState<PublicGame[]>([]),[gamesError,setGamesError]=useState(''),[loading,setLoading]=useState(true),[retry,setRetry]=useState(0);
 const ids=JSON.stringify(c?.featuredGameIds||[]);
 useEffect(()=>{let active=true;setLoading(true);setGamesError('');void Promise.allSettled((c?.featuredGameIds||[]).map(getPublicGame)).then(results=>{if(active){setFeatured(results.flatMap(result=>result.status==='fulfilled'?[result.value]:[]));if(results.some(result=>result.status==='rejected'&&!String((result as PromiseRejectedResult).reason?.code||'').endsWith('not-found')))setGamesError('تعذر تحميل بعض الألعاب المميزة.');}}).catch(e=>{if(active)setGamesError(authError(e));}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[ids,retry]);
 if(!c)return <section className="page">{error?<Alert tone="error">{error}<Button onClick={()=>void refresh()}>إعادة تحميل الموقع</Button></Alert>:<LoadingState label="جارٍ تحميل محتوى المنصة…"/>}</section>;
 return <>{error&&<Alert>{error} — يظهر آخر محتوى تم تحميله.</Alert>}{gamesError&&<Alert tone="error">{gamesError}<Button variant="secondary" onClick={()=>setRetry(n=>n+1)}>إعادة تحميل الألعاب</Button></Alert>}{(['hero','banners','featured'] as const).filter(section=>!c.hiddenSections.includes(section)).map(section=>{
 if(section==='hero')return <section key={section} className={`hero${c.heroImageVisible?'':' hero--image-hidden'}`} aria-label="مرحبًا بك"><div>{c.heroEyebrow&&<p className="eyebrow">{c.heroEyebrow}</p>}{c.heroTitle&&<h1 id="home-title">{c.heroTitle}</h1>}{c.heroDescription&&<p className="lead">{c.heroDescription}</p>}</div>{c.heroImageVisible&&<div className={`hero-art${c.heroImageUrl?' hero-art--custom':''}`} aria-hidden="true">{c.heroImageUrl?<img key={c.heroImageUrl} className="hero-image" src={c.heroImageUrl} alt="" decoding="async" fetchPriority="high"/>:<><div className="art-grid"><div className="art-tile art-tile--coral">لعب</div><div className="art-tile art-tile--lime">؟</div><div className="art-tile art-tile--dark">+</div><div className="art-tile art-tile--outline">جمعة</div></div><span className="art-caption">{c.tagline}</span></>}</div>}</section>;
 if(section==='banners')return <BannerCarousel key={section} banners={c.banners} cornerStyle={c.bannerCornerStyle}/>;
 if(section==='featured')return <section className="section home-featured-section" key={section}><div className="section-heading"><h2><BrandMark symbol={6}/>ألعاب مميزة</h2><LinkButton to="/games" variant="secondary">مشاهدة الألعاب</LinkButton></div>{loading?<LoadingState label="جارٍ تحميل الألعاب المميزة…"/>:featured.length?<GameCards items={featured}/>:<EmptyState title="نجهّز الألعاب المميزة">ستظهر الألعاب التي تختارها هنا.</EmptyState>}</section>;
 })}</>;
}

