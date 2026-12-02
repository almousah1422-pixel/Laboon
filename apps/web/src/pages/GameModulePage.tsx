import {lazy,Suspense,useEffect,useMemo,useState} from 'react';
import {useSearchParams} from 'react-router';
import {Alert,LinkButton,LoadingState,LoadingLogoContext} from '../../../../packages/design-system';
import {authError} from '../../../../packages/core/auth';
import {getAdminGame,getPlayableGame} from '../../../../packages/core/game-registry/service';
import {getGameSession} from '../../../../packages/core/game-sessions';
import {playModules,adminModules} from '../../../../packages/core/game-registry/loaders';
import {PlayerGate} from '../components/PlayerGate';
import {AdminGate} from '../components/AdminGate';
import {GameFullscreenShell} from '../components/GameFullscreenShell';
function Module({id,admin}:{id:string;admin:boolean}){
  const [params]=useSearchParams();const sessionId=params.get('sessionId')||undefined;const roomRoute=id==='secret-hitler'&&params.has('room');const [ready,setReady]=useState(false);const [error,setError]=useState('');const [loaded,setLoaded]=useState(false);
  const loader=(admin?adminModules:playModules)[id];const Component=useMemo(()=>loader?lazy(loader):null,[loader]);
  useEffect(()=>{let active=true;setReady(false);setLoaded(false);setError('');async function verify(){if(admin){const access=await getAdminGame(id);if(!access.canEdit)throw Error('إدارة محتوى هذه اللعبة تحتاج صلاحية إدارتها.');}else if(sessionId){const session=await getGameSession(sessionId);if(session.gameId!==id||session.status!=='active')throw Error('ابدأ المباراة من غرفتها أو عد إلى مباراة نشطة تخص هذه اللعبة.');}else if(!roomRoute)await getPlayableGame(id);if(active)setReady(true);}void verify().catch(e=>{if(active)setError(authError(e));}).finally(()=>{if(active)setLoaded(true);});return()=>{active=false;};},[admin,id,sessionId,roomRoute]);
  if(!loaded)return <section className="page"><LoadingState label="جارٍ التحقق من صلاحية الوصول…"/></section>;
  if(!ready||!Component)return <section className="page"><h1>{admin?'إدارة اللعبة':'تعذر فتح اللعبة'}</h1><Alert tone="error">{error||'ملفات هذه اللعبة غير متاحة.'}</Alert><div className="actions"><LinkButton to={admin?'/admin/games':'/my-games'}>{admin?'إدارة الألعاب':'ألعابي'}</LinkButton>{sessionId&&!admin&&<LinkButton to={`/sessions/${sessionId}`} variant="secondary">العودة للمباراة</LinkButton>}</div></section>;
  return <Suspense fallback={<LoadingState label="جارٍ تحميل اللعبة…"/>}>{admin?<LoadingLogoContext.Provider value={null}><Component gameId={id} sessionId={sessionId}/></LoadingLogoContext.Provider>:<GameFullscreenShell><LoadingLogoContext.Provider value={null}><Component gameId={id} sessionId={sessionId}/></LoadingLogoContext.Provider></GameFullscreenShell>}</Suspense>;
}
export function GameModulePage({gameId,admin=false}:{gameId:string;admin?:boolean}){const [params]=useSearchParams();const invitation=gameId==='secret-hitler'&&params.has('room');return admin?<AdminGate><Module id={gameId} admin/></AdminGate>:invitation?<Module id={gameId} admin={false}/>:<PlayerGate><Module id={gameId} admin={false}/></PlayerGate>;}

