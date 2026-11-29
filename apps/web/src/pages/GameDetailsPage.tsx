import {useEffect,useState} from 'react';
import {useParams} from 'react-router';
import {Alert,Badge,Card,LinkButton,LoadingState} from '../../../../packages/design-system';
import {authError} from '../../../../packages/core/auth';
import {games} from '../../../../packages/core/game-registry';
import {getPublicGame,getPlayableGame} from '../../../../packages/core/game-registry/service';
import type {PublicGame} from '../../../../packages/shared-types/games';
import {useAccountAccess} from '../app/useAccountAccess';
import {useAuth} from '../app/AuthProvider';
import {getPublicSeoSettings} from '../../../../packages/core/seo';
import {GameCover} from '../components/GameCover';
export function GameDetailsPage({aliasGameId}:{aliasGameId?:string}={}){
  const route=useParams();const gameId=aliasGameId||route.gameId||'';const [game,setGame]=useState<PublicGame|null>(null);const [error,setError]=useState('');const [loaded,setLoaded]=useState(false);const [playable,setPlayable]=useState(false);const auth=useAuth();const {access}=useAccountAccess();
  const [resolvedId,setResolvedId]=useState(gameId);
  useEffect(()=>{let active=true;setLoaded(false);setGame(null);setError('');setPlayable(false);void(async()=>{try{let id=games.find(def=>def.id===gameId)?.id;if(!id){const {settings}=await getPublicSeoSettings();id=Object.entries(settings.games).find(([,seo])=>seo.slug.replace(/\/$/,'')===`/games/${gameId}`)?.[0];}if(!id||!games.some(def=>def.id===id))throw Error('اللعبة غير متاحة للعرض.');const value=await getPublicGame(id);if(active){setResolvedId(id);setGame(value);}}catch(e){if(active)setError(e instanceof Error?e.message:authError(e));}finally{if(active)setLoaded(true);}})();return()=>{active=false;};},[gameId]);
  useEffect(()=>{let active=true;setPlayable(false);if(auth.status==='authenticated'&&game?.enabled)void getPlayableGame(resolvedId).then(()=>{if(active)setPlayable(true);}).catch(()=>{});return()=>{active=false;};},[auth.status,auth.account?.uid,resolvedId,game?.enabled]);
  if(!loaded)return <section className="page"><LoadingState label="جارٍ تحميل اللعبة…"/></section>;
  if(!game)return <section className="page"><h1>اللعبة غير متاحة</h1>{error&&<Alert tone="error">{error}</Alert>}<div className="actions"><LinkButton to="/games">الألعاب</LinkButton></div></section>;
  const registered=games.find(def=>def.id===resolvedId)!;
  return <section className="page"><div className="page-heading"><p className="eyebrow">ألعاب لعبون</p><h1>{game.name}</h1><Badge tone={game.enabled?'success':'neutral'}>{game.enabled?'اللعب متاح':'التشغيل موقوف حاليًا'}</Badge>{game.description&&<p>{game.description}</p>}</div><GameCover src={game.coverImageUrl||game.imageUrl} alt={game.name}/><div className="status-stack">{(game.instructions||game.audience)&&<Card>{game.instructions&&<><h2>طريقة اللعب والتعليمات</h2><p className="preserve-lines">{game.instructions}</p></>}{game.audience&&<><h3>المشاركون المناسبون</h3><p>{game.audience}</p></>}</Card>}<div className="actions">{playable&&<LinkButton to={registered.playPath}>ابدأ اللعب</LinkButton>}{game.purchaseUrl&&<a className="ds-button ds-button--secondary" href={game.purchaseUrl} target="_blank" rel="noopener noreferrer">شراء الاشتراك</a>}{access?.role!=='super-admin'&&<LinkButton to="/activate" variant="secondary">تفعيل كود</LinkButton>}<LinkButton to="/games" variant="quiet">الألعاب</LinkButton></div></div></section>;
}
