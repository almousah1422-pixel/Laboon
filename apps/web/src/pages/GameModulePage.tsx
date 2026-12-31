import {retryChunk} from '../components/LazyPage';
import {preloadGameEntry} from '../app/game-entry-preload';
import {useAuth} from '../app/AuthProvider';
import {lazy,Suspense,useEffect,useMemo,useState,type ReactNode} from 'react';
import {useLocation,useSearchParams} from 'react-router';
import {Alert,Button,LinkButton,LoadingState,LoadingLogoContext} from '../../../../packages/design-system';
import {authError} from '../../../../packages/core/auth';
import {getAdminGame,getPlayableGame} from '../../../../packages/core/game-registry/service';
import {getGameSession} from '../../../../packages/core/game-sessions';
import {playModules,adminModules} from '../../../../packages/core/game-registry/loaders';
import {PlayerGate} from '../components/PlayerGate';
import {AdminGate} from '../components/AdminGate';
import {GameFullscreenShell} from '../components/GameFullscreenShell';
import {isGameSurface} from '../styles/site-brand';

export function GameModuleShell({admin,children}:{admin:boolean;children:ReactNode}){
  const {pathname}=useLocation();
  if(admin&&!isGameSurface(pathname))return children;
  const gameContent=<LoadingLogoContext.Provider value={null}>{children}</LoadingLogoContext.Provider>;
  return admin?gameContent:<GameFullscreenShell>{gameContent}</GameFullscreenShell>;
}

function Module({id,admin}:{id:string;admin:boolean}){
  const [params]=useSearchParams();const sessionId=params.get('sessionId')||undefined;const roomRoute=id==='al-taghia'&&params.has('room');const [ready,setReady]=useState(false);const [error,setError]=useState('');const [loaded,setLoaded]=useState(false);const [attempt,setAttempt]=useState(0);
  const loader=(admin?adminModules:playModules)[id];const prepared=useMemo(()=>{if(!loader)return null;let flight:ReturnType<typeof loader>|undefined;const load=()=>flight??=loader().catch(error=>{if(attempt)return retryChunk<Awaited<ReturnType<typeof loader>>>(error);throw error;});return{load,Component:lazy(load)};},[loader,attempt]);const Component=prepared?.Component;
  useEffect(()=>{let active=true,stage='access';setReady(false);setLoaded(false);setError('');const deadline=setTimeout(()=>{if(active){setError(stage==='access'?'استغرق التحقق الآمن من الوصول وقتًا أطول من المتوقع. أعد المحاولة.':'استغرق تحميل ملفات اللعبة وقتًا أطول من المتوقع. أعد المحاولة.');setLoaded(true);}},12000);async function verify(){const preload=prepared?.load();void preload?.catch(()=>{});if(admin){const access=await getAdminGame(id);if(!access.canEdit)throw Error('إدارة محتوى هذه اللعبة تحتاج صلاحية إدارتها.');}else if(sessionId){const session=await getGameSession(sessionId);if(session.gameId!==id||session.status!=='active')throw Error('ابدأ المباراة من غرفتها أو عد إلى مباراة نشطة تخص هذه اللعبة.');}else if(!roomRoute&&id!=='addadha')await getPlayableGame(id);stage='files';await preload;if(active){setReady(true);setError('');}}void verify().catch(e=>{if(active)setError(authError(e));}).finally(()=>{clearTimeout(deadline);if(active)setLoaded(true);});return()=>{active=false;clearTimeout(deadline);};},[admin,id,sessionId,roomRoute,prepared,attempt]);
  if(!loaded)return <section className="page"><LoadingState label="جارٍ التحقق من صلاحية الوصول…"/></section>;
  if(!ready||!Component)return <section className="page"><h1>{admin?'إدارة اللعبة':'تعذر فتح اللعبة'}</h1><Alert tone="error">{error||'ملفات هذه اللعبة غير متاحة.'}</Alert><div className="actions"><Button variant="secondary" onClick={()=>setAttempt(n=>n+1)}>إعادة المحاولة</Button><LinkButton to={admin?'/admin/games':'/my-games'}>{admin?'إدارة الألعاب':'ألعابي'}</LinkButton>{sessionId&&!admin&&<LinkButton to={`/sessions/${sessionId}`} variant="secondary">العودة للمباراة</LinkButton>}</div></section>;
  return <Suspense fallback={<LoadingState label={admin?'جارٍ تحميل إدارة اللعبة…':'جارٍ تحميل اللعبة…'}/>}><GameModuleShell admin={admin}><Component gameId={id} sessionId={sessionId}/></GameModuleShell></Suspense>;
}
export function GameModulePage({gameId,admin=false}:{gameId:string;admin?:boolean}){const [params]=useSearchParams();const auth=useAuth();const invitation=gameId==='al-taghia'&&params.has('room');useEffect(()=>{if(!admin&&!invitation&&auth.status==='authenticated')void preloadGameEntry(gameId).catch(()=>{});},[admin,invitation,auth.status,gameId]);return admin?<AdminGate><Module id={gameId} admin/></AdminGate>:invitation?<Module id={gameId} admin={false}/>:<PlayerGate><Module id={gameId} admin={false}/></PlayerGate>;}

