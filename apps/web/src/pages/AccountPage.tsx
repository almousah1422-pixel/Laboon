import { useState } from 'react';
import { Navigate } from 'react-router';
import { Alert, Button, Card, LinkButton, LoadingState } from '../../../../packages/design-system';
import { authController, authError } from '../../../../packages/core/auth';
import { useAuth } from '../app/AuthProvider';
import {useAccountAccess} from '../app/useAccountAccess';
import {AdminEntryLink} from '../components/AdminGate';
const providerName=(id:string)=>({'password':'البريد وكلمة المرور','google.com':'Google','apple.com':'Apple'}[id]||id);
export function AccountPage(){
  const auth=useAuth();const {access,loading:accessLoading,error:accessError}=useAccountAccess();const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [message,setMessage]=useState('');
  if(auth.status==='loading')return <section className="page"><LoadingState label="جارٍ التحقق من الجلسة…"/></section>;
  if(auth.status==='guest')return <Navigate to="/auth" replace/>;
  if(!auth.account)return <section className="page"><h1>سجّل الدخول مجددًا</h1><Alert tone="error">{auth.message||'لم نتمكن من تأكيد الجلسة.'}</Alert><div className="actions"><a className="ds-button ds-button--primary" href="/auth">تسجيل الدخول</a></div></section>;
  if(accessLoading)return <LoadingState/>;
  if(accessError||!access)return <Alert tone="error">{accessError||'تعذر التحقق من الحساب.'}</Alert>;
  const root=access.role==='super-admin';
  const account=auth.account;
  async function run(action:()=>Promise<unknown>,success?:string){setBusy(true);setError('');setMessage('');try{await action();if(success)setMessage(success);}catch(e){setError(authError(e));}finally{setBusy(false);}}
  return <section className="page"><div className="page-heading"><p className="eyebrow">حسابي</p><h1>حيّاك{account.displayName?`، ${account.displayName}`:''}.</h1><p>بيانات حسابك في لعبون.</p></div><div className="status-stack">
    {error&&<Alert tone="error">{error}</Alert>}{message&&<Alert tone="success">{message}</Alert>}
    <div className="actions"><AdminEntryLink/>{!root&&<LinkButton variant="secondary" to="/account/history">اشتراكاتي وسجل حسابي</LinkButton>}</div>
    {root?<Card><h2>حساب الإدارة الرئيسي</h2><p>هذا الحساب مخصص لإدارة المنصة. للعب استخدم حساب لاعب مستقل.</p></Card>:<Card><h2>ألعابك واشتراكاتك</h2><p>راجع صلاحية ألعابك ومحاولاتك، أو أضف اشتراكًا بكود جديد.</p><div className="actions"><LinkButton to="/my-games">ألعابي</LinkButton><LinkButton variant="secondary" to="/activate">تفعيل كود</LinkButton><LinkButton variant="secondary" to="/sessions">مبارياتي</LinkButton></div></Card>}
    <Card><dl className="environment-details"><dt>الاسم</dt><dd>{account.displayName||'لم يُضف اسم بعد'}</dd><dt>البريد</dt><dd dir="ltr">{account.email||'لم يشارك مزود الدخول بريدًا'}</dd><dt>تاريخ إنشاء الحساب</dt><dd>{new Intl.DateTimeFormat('ar-SA',{dateStyle:'medium',calendar:'gregory'}).format(new Date(account.createdAt))}</dd><dt>طرق الدخول</dt><dd>{account.providers.map(providerName).join('، ')}</dd></dl></Card>

    <div><Button variant="secondary" busy={busy} onClick={()=>void run(()=>authController.logout())}>تسجيل الخروج</Button></div>
  </div></section>;
}
