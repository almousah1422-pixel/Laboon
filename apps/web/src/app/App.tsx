import { Suspense } from 'react';
import { Routes, Route } from 'react-router';
import { LoadingState } from '../../../../packages/design-system';
import { SiteLayout } from '../layouts/SiteLayout';
import { HomePage } from '../pages/HomePage';
import { GamesPage } from '../pages/GamesPage';
import { AboutPage } from '../pages/AboutPage';
import { FAQPage } from '../pages/FAQPage';
import { PrivacyPage, AdminPrivacyPreview } from '../pages/PrivacyPage';
import { AdminGate } from '../components/AdminGate';
import { SitePagePreview } from '../pages/SitePagePreview';
import { SubscriptionPage } from '../pages/SubscriptionPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { AuthPage } from '../pages/AuthPage';
import { AccountPage } from '../pages/AccountPage';
import {ActivatePage} from '../pages/ActivatePage';
import {MyGamesPage} from '../pages/MyGamesPage';
import {GameSessionsPage} from '../pages/GameSessionsPage';
import {GameRoomJoinPage} from '../pages/GameRoomJoinPage';
import {GameSessionPage} from '../pages/GameSessionPage';
import {AdminHomePage,AdminGamesPage,AdminGameEditorPage} from '../pages/AdminGamesPage';
import {GameDetailsPage} from '../pages/GameDetailsPage';
import {GameModulePage} from '../pages/GameModulePage';
import {games} from '../../../../packages/core/game-registry';
import {AdminAccountsPage,AdminAccountDetailPage} from '../pages/AdminAccountsPage';
import {AccountHistoryPage} from '../pages/AccountHistoryPage';
import {AdminSitePage} from '../pages/AdminSitePage';
import {AdminCodesPage,AdminCodeBatchPage} from '../pages/AdminCodesPage';
import {AdminSeoPage} from '../pages/AdminSeoPage';
import {SeoAliasPage} from '../pages/SeoAliasPage';
import {SiteContentProvider} from './SiteContentProvider';
export function App(){return <SiteContentProvider><SiteLayout><Suspense fallback={<LoadingState label="جارٍ تحميل الصفحة…"/>}><Routes>
<Route path="/" element={<HomePage/>}/><Route path="/games" element={<GamesPage/>}/><Route path="/games/:gameId" element={<GameDetailsPage/>}/><Route path="/admin" element={<AdminHomePage/>}/><Route path="/admin/games" element={<AdminGamesPage/>}/><Route path="/admin/games/:gameId" element={<AdminGameEditorPage/>}/>
{games.flatMap(game=>[<Route key={`play-${game.id}`} path={game.playPath} element={<GameModulePage gameId={game.id}/>}/>,<Route key={`admin-${game.id}`} path={game.adminPath} element={<GameModulePage gameId={game.id} admin/>}/>])}
<Route path="/about" element={<AboutPage/>}/><Route path="/faq" element={<FAQPage/>}/><Route path="/privacy" element={<PrivacyPage/>}/><Route path="/admin/site/privacy-preview" element={<AdminGate><AdminPrivacyPreview/></AdminGate>}/><Route path="/admin/site/preview/:page" element={<AdminGate><SitePagePreview/></AdminGate>}/><Route path="/subscribe" element={<SubscriptionPage/>}/><Route path="/auth" element={<AuthPage/>}/><Route path="/account" element={<AccountPage/>}/><Route path="/account/history" element={<AccountHistoryPage/>}/><Route path="/admin/accounts" element={<AdminAccountsPage/>}/><Route path="/admin/accounts/:uid" element={<AdminAccountDetailPage/>}/><Route path="/admin/site" element={<AdminSitePage/>}/><Route path="/admin/seo" element={<AdminSeoPage/>}/><Route path="/admin/codes" element={<AdminCodesPage/>}/><Route path="/admin/codes/:batchId" element={<AdminCodeBatchPage/>}/><Route path="/activate" element={<ActivatePage/>}/><Route path="/my-games" element={<MyGamesPage/>}/><Route path="/sessions" element={<GameSessionsPage/>}/><Route path="/sessions/:sessionId" element={<GameSessionPage/>}/><Route path="/games/:gameId/rooms/join" element={<GameRoomJoinPage/>}/><Route path="*" element={<SeoAliasPage/>}/>
</Routes></Suspense></SiteLayout></SiteContentProvider>;}
