import {useCallback,useEffect,useRef,useState} from 'react';
import {Alert,Badge,Button,Card,EmptyState,LinkButton,LoadingState} from '../../../../packages/design-system';
import {authError} from '../../../../packages/core/auth';
import {listMySubscriptions} from '../../../../packages/core/subscriptions';
import {games} from '../../../../packages/core/game-registry';
import type {SubscriptionView} from '../../../../packages/shared-types/subscriptions';
import {PlayerGate} from '../components/PlayerGate';
import {GameCover} from '../components/GameCover';
import {isVisibleSubscription,nextLocalSubscriptionChange,statusAt} from './my-games-policy.mjs';
const labels={active:'نشط',expired:'انتهى الاشتراك',exhausted:'نفدت المحاولات',paused:'اللعبة غير متاحة',cancelled:'ملغى'};
const date=(value:number)=>new Intl.DateTimeFormat('ar-SA',{dateStyle:'medium',timeStyle:'short',calendar:'gregory'}).format(value);
function SubscriptionList(){
  const [items,setItems]=useState<SubscriptionView[]>([]);const [cursor,setCursor]=useState<string|null>(null);const [busy,setBusy]=useState(true);const [error,setError]=useState('');const [loaded,setLoaded]=useState(false);
  const [clock,setClock]=useState({server:0,client:0});const [tick,setTick]=useState(Date.now());const version=useRef(0);
  const load=useCallback(async(next?:string)=>{const current=++version.current;setBusy(true);setError('');try{const page=await listMySubscriptions(next);if(current!==version.current)return;setItems(old=>next?[...old,...page.items]:page.items);setCursor(page.nextCursor);setClock({server:page.serverNow,client:Date.now()});setTick(Date.now());setLoaded(true);}catch(e){if(current===version.current)setError(authError(e));}finally{if(current===version.current)setBusy(false);}},[]);
  useEffect(()=>{void load();return()=>{version.current++;};},[load]);
  const now=clock.server+(tick-clock.client);
  useEffect(()=>{const deadlines=items.flatMap(item=>item.nextChangeAt!==null&&item.nextChangeAt>now?[item.nextChangeAt]:[]);if(!deadlines.length)return;const deadline=Math.min(...deadlines);const timer=window.setTimeout(()=>{const current=clock.server+(Date.now()-clock.client);if(deadline<=current+50)void load();else setTick(Date.now());},Math.min(2_147_000_000,Math.max(0,deadline-now+50)));return()=>window.clearTimeout(timer);},[items,clock,now,load]);
  useEffect(()=>{const deadline=nextLocalSubscriptionChange(items,now);if(deadline===null)return;const timer=window.setTimeout(()=>setTick(Date.now()),Math.min(2_147_000_000,Math.max(0,deadline-now+10)));return()=>window.clearTimeout(timer);},[items,now]);
  const visibleItems=items.filter(item=>isVisibleSubscription(item,now));
  return <section className="page"><div className="page-heading"><p className="eyebrow">حساب اللاعب</p><h1>ألعابي واشتراكاتي</h1><p>صلاحية الوصول ورصيد المحاولات لكل لعبة. لا تُخصم محاولة بمجرد فتح الصفحة.</p><div className="actions"><LinkButton to="/activate">تفعيل كود</LinkButton><Button variant="secondary" disabled={busy} onClick={()=>void load()}>تحديث الاشتراكات</Button></div></div>
    {error&&<Alert tone="error">{error}</Alert>}{busy&&!loaded&&<LoadingState label="جارٍ تحميل اشتراكاتك…"/>}
    {loaded&&visibleItems.length===0&&!cursor&&<EmptyState title={items.length?'انتهت مدة ظهور الألعاب المنتهية':'لا توجد اشتراكات بعد'} action={<LinkButton to="/activate">تفعيل كود</LinkButton>}>{items.length?'يمكنك تفعيل اشتراك جديد لإظهار اللعبة مجددًا.':'تظهر الألعاب هنا بعد تفعيل كود صالح مرتبط بحسابك.'}</EmptyState>}
    <div className="subscription-grid">{visibleItems.map(item=>{const status=statusAt(item,now);const registered=games.find(game=>game.id===item.gameId);return <Card key={item.gameId}><GameCover src={item.coverImageUrl||item.imageUrl} alt={item.gameName}/><Badge tone={status==='active'?'success':'neutral'}>{labels[status]}</Badge><h2>{item.gameName}</h2><dl className="subscription-details"><dt>بداية الاشتراك</dt><dd>{date(item.startedAt)}</dd><dt>نهاية الوصول</dt><dd>{item.endsAt===null?'دون حد زمني':date(item.endsAt)}</dd><dt>الوقت المتبقي</dt><dd>{item.endsAt===null?'دون حد زمني':`${Math.max(0,Math.ceil((item.endsAt-now)/86_400_000))} يوم`}</dd><dt>المحاولات المتاحة</dt><dd>{status==='expired'?'٠':item.unlimited?'غير محدودة':item.remainingAttempts}</dd></dl>{status==='active'&&registered?<div className="actions"><LinkButton to={registered.playPath}>اللعب</LinkButton></div>:status==='active'?<p>تشغيل هذه اللعبة غير متاح حاليًا.</p>:null}{item.purchaseUrl&&<a className="ds-button ds-button--secondary" href={item.purchaseUrl} target="_blank" rel="noopener noreferrer">شراء اشتراك جديد</a>}</Card>;})}</div>
    {cursor&&<div className="actions"><Button variant="secondary" busy={busy} onClick={()=>void load(cursor)}>عرض المزيد</Button></div>}
  </section>;
}
export function MyGamesPage(){return <PlayerGate><SubscriptionList/></PlayerGate>;}

