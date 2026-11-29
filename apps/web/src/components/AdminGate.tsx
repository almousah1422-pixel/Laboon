import {createContext,useContext,useEffect,useState,type ReactNode} from 'react';
import {Alert,LinkButton,LoadingState} from '../../../../packages/design-system';
import {getMyAccess} from '../../../../packages/core/permissions';
import {authError} from '../../../../packages/core/auth';
import type {AccessProfile} from '../../../../packages/shared-types/permissions';
import {SessionGate} from './PlayerGate';
const Context=createContext<AccessProfile|null>(null);
export function useAdminAccess(){const access=useContext(Context);if(!access)throw Error('صفحة الإدارة خارج نطاق الصلاحيات.');return access;}
function Access({children}:{children:ReactNode}){
  const [access,setAccess]=useState<AccessProfile|null>(null);const [error,setError]=useState('');const [loaded,setLoaded]=useState(false);
  useEffect(()=>{let active=true;let request=0;async function read(){const current=++request;try{const value=await getMyAccess();if(active&&current===request){setAccess(value);setError('');}}catch(e){if(active&&current===request){setAccess(null);setError(authError(e));}}finally{if(active&&current===request)setLoaded(true);}}void read();const timer=window.setInterval(()=>void read(),30_000);return()=>{active=false;window.clearInterval(timer);};},[]);
  if(!loaded)return <section className="page"><LoadingState label="جارٍ التحقق من صلاحيات الإدارة…"/></section>;
  if(!access||access.role==='player')return <section className="page"><h1>لوحة الإدارة</h1><Alert tone="error">{error||'لا يملك حسابك صلاحية الدخول إلى لوحة الإدارة.'}</Alert><div className="actions"><LinkButton to="/account">حسابي</LinkButton></div></section>;
  return <Context.Provider value={access}>{children}</Context.Provider>;
}
export function AdminGate({children}:{children:ReactNode}){return <SessionGate><Access>{children}</Access></SessionGate>;}
export function AdminEntryLink(){const [visible,setVisible]=useState(false);useEffect(()=>{let active=true;void getMyAccess().then(value=>{if(active)setVisible(value.role!=='player');}).catch(()=>{});return()=>{active=false;};},[]);return visible?<LinkButton to="/admin" variant="secondary">لوحة الإدارة</LinkButton>:null;}
