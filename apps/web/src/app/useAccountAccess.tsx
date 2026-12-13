import {createContext,useContext,useEffect,useState,useCallback,type ReactNode} from 'react';
import {useAuth} from './AuthProvider';
import {getMyAccess} from '../../../../packages/core/permissions';
import {authError} from '../../../../packages/core/auth';
import {diagnostic,isTransient,safeError} from '../../../../packages/core/diagnostics';
import {setSessionVerified} from '../../../../packages/core/transport/session-verification.mjs';
import type {AccessProfile} from '../../../../packages/shared-types/permissions';
type State={uid?:string;access:AccessProfile|null;error:string;loading:boolean};
const Context=createContext<State&{retry():void}>({access:null,error:'',loading:true,retry:()=>{}});
export function AccountAccessProvider({children}:{children:ReactNode}){
 const auth=useAuth();const uid=auth.status==='authenticated'?auth.account?.uid:undefined;
 const [state,setState]=useState<State>({access:null,error:'',loading:false});
 const [attempt,setAttempt]=useState(0);const retry=useCallback(()=>{setState(previous=>({...previous,error:'',loading:!previous.access}));setAttempt(n=>n+1);},[]);
 useEffect(()=>{if(!uid){setSessionVerified('access',true);setState({access:null,error:'',loading:false});return;}if(auth.verificationPending){setSessionVerified('access',false);return;}let active=true,flight=false,timer:ReturnType<typeof setTimeout>|undefined;let last=0,failures=0;
 const load=async()=>{if(flight||!active)return;flight=true;clearTimeout(timer);try{const access=await getMyAccess();if(active){failures=0;last=Date.now();setSessionVerified('access',true);diagnostic('access-live',{operation:'access'});setState(previous=>previous.uid===uid&&JSON.stringify(previous.access)===JSON.stringify(access)&&!previous.error&&!previous.loading?previous:{uid,access,error:'',loading:false});}}catch(e){if(active){failures++;setSessionVerified('access',false);diagnostic('access-pending',{operation:'access',...safeError(e)});setState(previous=>isTransient(e)&&previous.uid===uid&&previous.access?previous:{uid,access:null,error:authError(e),loading:false});}}finally{flight=false;if(active)timer=setTimeout(load,failures?Math.min(30000,2000*2**Math.min(failures-1,4)):30_000);}};
 void load();const wake=()=>{if(!document.hidden&&Date.now()-last>=30_000)void load();};document.addEventListener('visibilitychange',wake);window.addEventListener('online',wake);window.addEventListener('pageshow',wake);document.addEventListener('resume',wake);
 return()=>{active=false;clearTimeout(timer);document.removeEventListener('visibilitychange',wake);window.removeEventListener('online',wake);window.removeEventListener('pageshow',wake);document.removeEventListener('resume',wake);};},[uid,auth.verificationPending,attempt]);
 const value=state.uid===uid?state:{access:null,error:'',loading:!!uid};return <Context.Provider value={{...value,retry}}>{children}</Context.Provider>;
}
export const useAccountAccess=()=>useContext(Context);
