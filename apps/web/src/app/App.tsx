import {lazyPage as lazy} from '../components/LazyPage';
import {  Suspense } from 'react';
import { Routes, Route } from 'react-router';
import { LoadingState } from '../../../../packages/design-system';
import { SiteLayout } from '../layouts/SiteLayout';
import { HomePage } from '../pages/HomePage';
// The public catalogue is a primary navigation target; avoid a request on first click.
import {GamesPage} from '../pages/GamesPage';
const AboutPage=lazy(()=>import('../pages/AboutPage'),module=>({default:module.AboutPage}));
const FAQPage=lazy(()=>import('../pages/FAQPage'),module=>({default:module.FAQPage}));
const PrivacyPage=lazy(()=>import('../pages/PrivacyPage'),module=>({default:module.PrivacyPage}));
const AdminPrivacyPreview=lazy(()=>import('../pages/PrivacyPage'),module=>({default:module.AdminPrivacyPreview}));
import { AdminGate } from '../components/AdminGate';
const SitePagePreview=lazy(()=>import('../pages/SitePagePreview'),module=>({default:module.SitePagePreview}));
const SubscriptionPage=lazy(()=>import('../pages/SubscriptionPage'),module=>({default:module.SubscriptionPage}));
const NotFoundPage=lazy(()=>import('../pages/NotFoundPage'),module=>({default:module.NotFoundPage}));
const AuthPage=lazy(()=>import('../pages/AuthPage'),module=>({default:module.AuthPage}));
const AccountPage=lazy(()=>import('../pages/AccountPage'),module=>({default:module.AccountPage}));
const ActivatePage=lazy(()=>import('../pages/ActivatePage'),module=>({default:module.ActivatePage}));
const MyGamesPage=lazy(()=>import('../pages/MyGamesPage'),module=>({default:module.MyGamesPage}));
const GameSessionsPage=lazy(()=>import('../pages/GameSessionsPage'),module=>({default:module.GameSessionsPage}));
const GameRoomJoinPage=lazy(()=>import('../pages/GameRoomJoinPage'),module=>({default:module.GameRoomJoinPage}));
const GameSessionPage=lazy(()=>import('../pages/GameSessionPage'),module=>({default:module.GameSessionPage}));
const AdminHomePage=lazy(()=>import('../pages/AdminGamesPage'),module=>({default:module.AdminHomePage}));
const AdminGamesPage=lazy(()=>import('../pages/AdminGamesPage'),module=>({default:module.AdminGamesPage}));
const AdminGameEditorPage=lazy(()=>import('../pages/AdminGamesPage'),module=>({default:module.AdminGameEditorPage}));
import {GameDetailsPage} from '../pages/GameDetailsPage';
const GameModulePage=lazy(()=>import('../pages/GameModulePage'),module=>({default:module.GameModulePage}));
import {games} from '../../../../packages/core/game-registry';
const AdminAccountsPage=lazy(()=>import('../pages/AdminAccountsPage'),module=>({default:module.AdminAccountsPage}));
const AdminAccountDetailPage=lazy(()=>import('../pages/AdminAccountsPage'),module=>({default:module.AdminAccountDetailPage}));
const AccountHistoryPage=lazy(()=>import('../pages/AccountHistoryPage'),module=>({default:module.AccountHistoryPage}));
const AdminSitePage=lazy(()=>import('../pages/AdminSitePage'),module=>({default:module.AdminSitePage}));
const AdminCodesPage=lazy(()=>import('../pages/AdminCodesPage'),module=>({default:module.AdminCodesPage}));
const AdminCodeBatchPage=lazy(()=>import('../pages/AdminCodesPage'),module=>({default:module.AdminCodeBatchPage}));
const AdminSeoPage=lazy(()=>import('../pages/AdminSeoPage'),module=>({default:module.AdminSeoPage}));
const SeoAliasPage=lazy(()=>import('../pages/SeoAliasPage'),module=>({default:module.SeoAliasPage}));
import {SiteContentProvider} from './SiteContentProvider';
export function App(){return <SiteContentProvider><SiteLayout><Suspense fallback={<LoadingState label="جارٍ تحميل الصفحة…"/>}><Routes>
<Route path="/" element={<HomePage/>}/><Route path="/games" element={<GamesPage/>}/><Route path="/games/:gameId" element={<GameDetailsPage/>}/><Route path="/admin" element={<AdminHomePage/>}/><Route path="/admin/games" element={<AdminGamesPage/>}/><Route path="/admin/games/:gameId" element={<AdminGameEditorPage/>}/>
{games.flatMap(game=>[<Route key={`play-${game.id}`} path={game.playPath} element={<GameModulePage gameId={game.id}/>}/>,<Route key={`admin-${game.id}`} path={game.adminPath} element={<GameModulePage gameId={game.id} admin/>}/>])}
<Route path="/about" element={<AboutPage/>}/><Route path="/faq" element={<FAQPage/>}/><Route path="/privacy" element={<PrivacyPage/>}/><Route path="/admin/site/privacy-preview" element={<AdminGate><AdminPrivacyPreview/></AdminGate>}/><Route path="/admin/site/preview/:page" element={<AdminGate><SitePagePreview/></AdminGate>}/><Route path="/subscribe" element={<SubscriptionPage/>}/><Route path="/auth" element={<AuthPage/>}/><Route path="/account" element={<AccountPage/>}/><Route path="/account/history" element={<AccountHistoryPage/>}/><Route path="/admin/accounts" element={<AdminAccountsPage/>}/><Route path="/admin/accounts/:uid" element={<AdminAccountDetailPage/>}/><Route path="/admin/site" element={<AdminSitePage/>}/><Route path="/admin/seo" element={<AdminSeoPage/>}/><Route path="/admin/codes" element={<AdminCodesPage/>}/><Route path="/admin/codes/:batchId" element={<AdminCodeBatchPage/>}/><Route path="/activate" element={<ActivatePage/>}/><Route path="/my-games" element={<MyGamesPage/>}/><Route path="/sessions" element={<GameSessionsPage/>}/><Route path="/sessions/:sessionId" element={<GameSessionPage/>}/><Route path="/games/:gameId/rooms/join" element={<GameRoomJoinPage/>}/><Route path="*" element={<SeoAliasPage/>}/>
</Routes></Suspense></SiteLayout></SiteContentProvider>;}
