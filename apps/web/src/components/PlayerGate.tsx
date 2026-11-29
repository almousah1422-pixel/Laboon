import type {ReactNode} from 'react';
import {Navigate} from 'react-router';
import {Alert,LinkButton,LoadingState} from '../../../../packages/design-system';
import {useAuth} from '../app/AuthProvider';
import {useAccountAccess} from '../app/useAccountAccess';
export function SessionGate({children}:{children:ReactNode}){
  const auth=useAuth();
  if(auth.status==='loading')return <section className="page"><LoadingState label="جارٍ التحقق من الجلسة…"/></section>;
  if(auth.status==='guest')return <Navigate to="/auth" replace/>;
  if(auth.status!=='authenticated'||!auth.account)return <section className="page"><h1>سجّل الدخول مجددًا</h1><Alert tone="error">{auth.message||'تعذر تأكيد الجلسة.'}</Alert><div className="actions"><LinkButton to="/auth">تسجيل الدخول</LinkButton></div></section>;
  return children;
}
function PlayerAccess({children}:{children:ReactNode}){
 const {access,error,loading}=useAccountAccess();
 if(loading)return <LoadingState label="جارٍ التحقق من الحساب…"/>;
 if(error||!access)return <Alert tone="error">{error||'تعذر التحقق من صلاحيات الحساب.'}</Alert>;
 if(access.role==='super-admin')return <Navigate to="/admin" replace/>;
 return children;
}
export function PlayerGate({children}:{children:ReactNode}){return <SessionGate><PlayerAccess>{children}</PlayerAccess></SessionGate>;}
