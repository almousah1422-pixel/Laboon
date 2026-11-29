import {useCallback,useEffect,useRef,useState} from 'react';
import {Alert,Badge,Button,Card,EmptyState,LinkButton,LoadingState} from '../../../../packages/design-system';
import {authError} from '../../../../packages/core/auth';
import {listMyGameSessions} from '../../../../packages/core/game-sessions';
import type {GameSessionSummary,GameSessionStatus} from '../../../../packages/shared-types/game-sessions';
import {PlayerGate} from '../components/PlayerGate';
export const sessionStatusLabel:Record<GameSessionStatus,string>={waiting:'بانتظار المشاركين',active:'جارية',completed:'مكتملة',closed:'مغلقة',expired:'منتهية الصلاحية'};
const date=(value:number)=>new Intl.DateTimeFormat('ar-SA',{dateStyle:'medium',timeStyle:'short',calendar:'gregory'}).format(value);
function Sessions(){
  const [items,setItems]=useState<GameSessionSummary[]>([]);const [cursor,setCursor]=useState<string|null>(null);const [busy,setBusy]=useState(true);const [loaded,setLoaded]=useState(false);const [error,setError]=useState('');const request=useRef(0);
  const load=useCallback(async(next?:string)=>{const version=++request.current;setBusy(true);setError('');try{const page=await listMyGameSessions(next);if(version!==request.current)return;setItems(old=>next?[...old,...page.items]:page.items);setCursor(page.nextCursor);setLoaded(true);}catch(e){if(version===request.current)setError(authError(e));}finally{if(version===request.current)setBusy(false);}},[]);
  useEffect(()=>{void load();return()=>{request.current++;};},[load]);
  return <section className="page"><div className="page-heading"><p className="eyebrow">العودة إلى اللعب</p><h1>مبارياتي</h1><p>المباريات التي بدأتَها والغرف التي انضممت إليها من داخل اللعبة.</p><div className="actions"><Button variant="secondary" disabled={busy} onClick={()=>void load()}>تحديث القائمة</Button></div></div>{error&&<Alert tone="error">{error}</Alert>}{busy&&!loaded&&<LoadingState label="جارٍ تحميل المباريات…"/>}{loaded&&!items.length&&<EmptyState title="لا توجد مباريات في حسابك" action={<LinkButton to="/my-games">ألعابي</LinkButton>}>تظهر المباراة هنا بعد بدئها من اللعبة، أو بعد انضمامك إلى غرفة عبر رابطها الخاص.</EmptyState>}<div className="subscription-grid">{items.map(item=><Card key={item.sessionId}><Badge tone={item.status==='active'?'success':'neutral'}>{sessionStatusLabel[item.status]}</Badge><h2>{item.gameName}</h2><p>{item.owner?'أنت صاحب المباراة':'مشارك'} · {item.mode==='room'?'غرفة':'لعب مباشر'}</p><p>تاريخ الإنشاء: {date(item.createdAt)}</p><div className="actions"><LinkButton variant="secondary" to={`/sessions/${item.sessionId}`}>{item.status==='active'||item.status==='waiting'?'العودة للمباراة':'عرض التفاصيل'}</LinkButton></div></Card>)}</div>{cursor&&<Button busy={busy} variant="secondary" onClick={()=>void load(cursor)}>عرض المزيد</Button>}</section>;
}
export function GameSessionsPage(){return <PlayerGate><Sessions/></PlayerGate>;}
