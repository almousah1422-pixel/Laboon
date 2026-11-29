import {useState} from 'react';
import {Alert,Button,Card,Dialog,LinkButton,TextField} from '../../../../packages/design-system';
import {authError} from '../../../../packages/core/auth';
import {previewActivationCode,redeemActivationCode} from '../../../../packages/core/subscriptions';
import type {ActivationPreview,ActivationResult} from '../../../../packages/shared-types/subscriptions';
import {PlayerGate} from '../components/PlayerGate';
const date=(time:number)=>new Intl.DateTimeFormat('ar-SA',{dateStyle:'medium',timeStyle:'short',calendar:'gregory'}).format(time);
function ActivationForm(){
  const [code,setCode]=useState('');const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  const [pending,setPending]=useState<{preview:ActivationPreview;code:string;operationId:string}|null>(null);
  const [result,setResult]=useState<ActivationResult|null>(null);
  async function preview(){setBusy(true);setError('');setResult(null);try{const value=await previewActivationCode(code);setPending({preview:value,code,operationId:crypto.randomUUID()});}catch(e){setError(authError(e));}finally{setBusy(false);}}
  async function confirm(){if(!pending)return;setBusy(true);setError('');try{setResult(await redeemActivationCode(pending.code,pending.preview.previewId,pending.operationId));setPending(null);setCode('');}catch(e){setError(authError(e));}finally{setBusy(false);}}
  return <section className="page auth-page"><div className="page-heading"><p className="eyebrow">تفعيل الألعاب</p><h1>كودك، وبداية اللعب.</h1><p>أدخل الكود الذي استلمته من جهة الشراء، ثم راجع تفاصيله قبل التفعيل.</p></div>
    {error&&!pending&&<Alert tone="error">{error}</Alert>}
    {result&&<Alert tone="success" title="تم تفعيل الكود">أُضيف الاشتراك إلى حسابك في {result.games.map(game=>game.gameName).join('، ')}.</Alert>}
    <Card><form className="stack" onSubmit={event=>{event.preventDefault();void preview();}}><TextField label="كود التفعيل" hint="يمكنك لصق الكود كاملًا مع الشرطات." value={code} onChange={e=>{setCode(e.target.value);setResult(null);}} required maxLength={100} dir="ltr" autoComplete="off" spellCheck={false} disabled={busy}/><Button type="submit" busy={busy}>معاينة الكود</Button></form></Card>
    <div className="actions"><LinkButton to="/my-games" variant="secondary">ألعابي واشتراكاتي</LinkButton><LinkButton to="/account" variant="quiet">حسابي</LinkButton></div>
    <Dialog open={pending!==null} title="مراجعة التفعيل" onClose={()=>{if(!busy){setPending(null);setError('');}}}>
      {pending&&<div className="stack"><p>يضيف الكود {pending.preview.durationDays===null?'محاولات دون حد زمني':`${pending.preview.durationDays} يومًا من الاشتراك`}، و{pending.preview.attempts===null?'محاولات غير محدودة':`${pending.preview.attempts} محاولة لكل لعبة`}.</p><ul>{pending.preview.games.map(game=><li key={game.gameId}><strong>{game.gameName}</strong>{game.endsAt!==null&&<> — الموعد المتوقع لانتهاء الوصول: {date(game.endsAt)}</>}</li>)}</ul><p>تبدأ المنحة عند التأكيد، وتضاف المدة إلى المدة غير المنتهية لكل لعبة. تحتفظ المحاولات السابقة بتاريخ انتهائها الأصلي. تنتهي المعاينة في {date(pending.preview.expiresAt)}.</p>{error&&<Alert tone="error">{error}</Alert>}<div className="actions"><Button busy={busy} onClick={()=>void confirm()}>تأكيد التفعيل</Button><Button disabled={busy} variant="quiet" onClick={()=>{setPending(null);setError('');}}>إلغاء</Button></div></div>}
    </Dialog>
  </section>;
}
export function ActivatePage(){return <PlayerGate><ActivationForm/></PlayerGate>;}
