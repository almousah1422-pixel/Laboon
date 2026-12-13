import {diagnostic} from '../../../../packages/core/diagnostics';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router';
import { Alert, Button, Card, Dialog, LinkButton, LoadingState, TextField } from '../../../../packages/design-system';
import { authController, authError, GoogleAccountCollision } from '../../../../packages/core/auth';
import { environment } from '../../../../packages/core/firebase';
import { useAuth } from '../app/AuthProvider';
import {useAccountAccess} from '../app/useAccountAccess';
function safeContinuePath(value:string|null){return value&&/^\/games\/[a-z0-9][a-z0-9-]{0,62}\/rooms\/join\?inviteCode=[a-fA-F0-9]{32}$/.test(value)?value:null;}
function SignedInDestination({continueTo}:{continueTo:string|null}){
  const {access,error,retry}=useAccountAccess();
  if(error)return <section className="page"><Alert tone="error">{error}</Alert><Button onClick={()=>{diagnostic('retry-click',{operation:'access'});retry();}}>إعادة المحاولة</Button></section>;
  if(!access)return <section className="page"><LoadingState label="جارٍ فتح حسابك…"/></section>;
  return <Navigate to={continueTo||(access.role==='player'?'/my-games':'/admin')} replace/>;
}
export function AuthPage(){
  const [params]=useSearchParams();const mode=params.get('mode')==='register'?'register':params.get('mode')==='reset'?'reset':'login';const continueTo=safeContinuePath(params.get('continue'));const continueQuery=continueTo?`&continue=${encodeURIComponent(continueTo)}`:'';
  const auth=useAuth();const [email,setEmail]=useState('');const [password,setPassword]=useState('');const [confirmation,setConfirmation]=useState('');const [name,setName]=useState('');
  const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [success,setSuccess]=useState('');const [collisionEmail,setCollisionEmail]=useState('');const [collisionPassword,setCollisionPassword]=useState('');
  if(auth.status==='authenticated')return <SignedInDestination continueTo={continueTo}/>;
  if(!environment.accountsEnabled)return <section className="page"><div className="page-heading"><h1>الدخول إلى لعبون</h1></div><Alert title="نجهّز خدمة الحسابات">خدمة الحسابات غير متاحة حاليًا. حاول لاحقًا.</Alert><div className="actions"><LinkButton to="/">العودة للرئيسية</LinkButton></div></section>;
  async function run(action:()=>Promise<unknown>){setError('');setSuccess('');setBusy(true);try{await action();}catch(e){setError(authError(e));}finally{setBusy(false);}}
  async function runGoogle(){setError('');setSuccess('');setBusy(true);try{await authController.loginProvider('google');}catch(e){if(e instanceof GoogleAccountCollision){setCollisionEmail(e.email);setCollisionPassword('');}else setError(authError(e));}finally{setBusy(false);}}
  async function submit(e:FormEvent){e.preventDefault();await run(async()=>{
    if(mode==='register'){if(password!==confirmation)throw Error('كلمتا المرور غير متطابقتين.');await authController.register(email,password,name);}
    else if(mode==='reset'){await authController.resetPassword(email);setSuccess('إن كان البريد مرتبطًا بحساب، ستصلك تعليمات الاستعادة. راجع البريد غير المرغوب أيضًا.');}
    else await authController.loginEmail(email,password);
  });}
  const title=mode==='register'?'حياك في لعبون.':mode==='reset'?'نساعدك ترجع لحسابك.':'حيّاك من جديد.';
  return <section className="page auth-page"><div className="page-heading"><p className="eyebrow">حساب لعبون</p><h1>{title}</h1><p>{mode==='register'?'حساب واحد يجمع ألعابك واشتراكاتك.':mode==='reset'?'أدخل بريد الحساب لإرسال رابط استعادة كلمة المرور.':'سجّل الدخول للوصول إلى حسابك.'}</p></div><Card>
    {auth.status==='loading'&&!busy&&<LoadingState label="جارٍ التحقق من الحساب…"/>}
    {(error||auth.message)&&<Alert tone="error">{error||auth.message}</Alert>}{success&&<Alert tone="success">{success}</Alert>}
    <form onSubmit={submit} className="account-form">
      {mode==='register'&&<TextField label="الاسم" value={name} required minLength={2} maxLength={80} autoComplete="name" onChange={e=>setName(e.target.value)}/>}
      <TextField label="البريد الإلكتروني" type="email" dir="ltr" value={email} required autoComplete="email" maxLength={254} onChange={e=>setEmail(e.target.value)}/>
      {mode!=='reset'&&<TextField label="كلمة المرور" type="password" dir="ltr" value={password} required minLength={mode==='register'?12:1} maxLength={128} autoComplete={mode==='register'?'new-password':'current-password'} hint={mode==='register'?'12 حرفًا على الأقل. لا تعِد استخدام كلمة مرور حساب آخر.':undefined} onChange={e=>setPassword(e.target.value)}/>}
      {mode==='register'&&<TextField label="تأكيد كلمة المرور" type="password" dir="ltr" value={confirmation} required minLength={12} maxLength={128} autoComplete="new-password" onChange={e=>setConfirmation(e.target.value)}/>}
      <Button type="submit" busy={busy}>{busy?'جارٍ تنفيذ الطلب…':mode==='register'?'إنشاء الحساب':mode==='reset'?'إرسال رابط الاستعادة':'تسجيل الدخول'}</Button>
    </form>
    {mode!=='reset'&&(environment.providers?.google||environment.providers?.apple)&&<div className="provider-buttons" aria-label="طرق دخول إضافية">{environment.providers.google&&<Button variant="secondary" disabled={busy} onClick={()=>void runGoogle()}>المتابعة باستخدام Google</Button>}{environment.providers.apple&&<Button variant="secondary" disabled={busy} onClick={()=>void run(()=>authController.loginProvider('apple'))}>المتابعة باستخدام Apple</Button>}</div>}
    <div className="account-links"><Link className="inline-link" to={mode==='register'?`/auth${continueTo?`?continue=${encodeURIComponent(continueTo)}`:''}`:`/auth?mode=register${continueQuery}`} onClick={()=>{setError('');setSuccess('');setPassword('');setConfirmation('');}}>{mode==='register'?'لديك حساب؟ سجّل الدخول':'جديد على لعبون؟ أنشئ حسابًا'}</Link>{mode!=='reset'&&<Link className="inline-link" to="/auth?mode=reset" onClick={()=>{setError('');setSuccess('');}}>نسيت كلمة المرور؟</Link>}{mode==='reset'&&<Link className="inline-link" to="/auth">العودة لتسجيل الدخول</Link>}</div>
  </Card><Dialog open={Boolean(collisionEmail)} title="هذا البريد لديه حساب في لعبون" onClose={()=>{if(!busy){setCollisionEmail('');setCollisionPassword('');}}}><form onSubmit={e=>{e.preventDefault();void run(async()=>{await authController.completeGoogleAccountLink(collisionPassword);setCollisionEmail('');setCollisionPassword('');});}}><p>البريد <b dir="ltr">{collisionEmail}</b> مستخدم في حساب موجود. أدخل كلمة مرور الحساب لإثبات ملكيته وربط Google به مع الاحتفاظ بألعابك واشتراكاتك.</p><TextField label="كلمة مرور حسابك الحالي" type="password" dir="ltr" autoComplete="current-password" value={collisionPassword} onChange={e=>setCollisionPassword(e.target.value)} required maxLength={128}/>{error&&<Alert tone="error">{error}</Alert>}<div className="actions"><Button type="submit" busy={busy}>{busy?'جارٍ التحقق…':'التحقق والمتابعة'}</Button><Button type="button" variant="quiet" disabled={busy} onClick={()=>{setCollisionEmail('');setCollisionPassword('');}}>إلغاء</Button></div></form></Dialog></section>;
}
