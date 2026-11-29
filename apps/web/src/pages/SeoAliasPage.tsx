import {useEffect,useState,type ReactNode} from 'react';
import {useLocation} from 'react-router';
import {getPublicSeoSettings} from '../../../../packages/core/seo';
import {NotFoundPage} from './NotFoundPage';
import {HomePage} from './HomePage';
import {AboutPage} from './AboutPage';
import {GamesPage} from './GamesPage';
import {SubscriptionPage} from './SubscriptionPage';
import {FAQPage} from './FAQPage';
import {PrivacyPage} from './PrivacyPage';
import {GameDetailsPage} from './GameDetailsPage';
import {LoadingState} from '../../../../packages/design-system';
import {useSiteContent} from '../app/SiteContentProvider';
import type {SeoPageKey} from '../../../../packages/shared-types/seo';
const pageComponents:Record<SeoPageKey,()=>ReactNode>={home:HomePage,about:AboutPage,games:GamesPage,subscribe:SubscriptionPage,faq:FAQPage,privacy:()=> <PrivacyPage/>};
export function SeoAliasPage(){const {pathname}=useLocation();const {content}=useSiteContent();const [match,setMatch]=useState<{page?:SeoPageKey;gameId?:string}|null>(null);useEffect(()=>{let active=true;setMatch(null);void getPublicSeoSettings().then(({settings})=>{if(!active)return;const page=Object.entries(settings.pages).find(([,entry])=>entry.slug.replace(/\/$/,'')===pathname.replace(/\/$/,''))?.[0] as SeoPageKey|undefined;const game=Object.entries(settings.games).find(([,entry])=>entry.slug.replace(/\/$/,'')===pathname.replace(/\/$/,''))?.[0];setMatch({...(page?{page}:{}),...(game?{gameId:game}:{})});}).catch(()=>{if(active)setMatch({});});return()=>{active=false;};},[pathname]);if(match===null)return <section className="page"><LoadingState label="جارٍ فتح الصفحة…"/></section>;if(match.page){const hidden=match.page==='home'?'hero':match.page==='games'?'games':match.page==='subscribe'?'purchase':match.page;if(content?.hiddenSections.includes(hidden as never))return <NotFoundPage/>;const Page=pageComponents[match.page];return <Page/>;}if(match.gameId)return <GameDetailsPage aliasGameId={match.gameId}/>;return <NotFoundPage/>;}
