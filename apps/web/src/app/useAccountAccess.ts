import {useEffect,useState} from 'react';
import {useAuth} from './AuthProvider';
import {getMyAccess} from '../../../../packages/core/permissions';
import {authError} from '../../../../packages/core/auth';
import type {AccessProfile} from '../../../../packages/shared-types/permissions';
export function useAccountAccess(){
 const auth=useAuth();const uid=auth.status==='authenticated'?auth.account?.uid:undefined;
 const [state,setState]=useState<{uid?:string;access:AccessProfile|null;error:string}>({access:null,error:''});
 useEffect(()=>{if(!uid)return;let active=true;let latest=0;async function load(){const n=++latest;try{const access=await getMyAccess();if(active&&n===latest)setState({uid,access,error:''});}catch(e){if(active&&n===latest)setState({uid,access:null,error:authError(e)});}}void load();const timer=window.setInterval(()=>void load(),30_000);return()=>{active=false;window.clearInterval(timer);};},[uid]);
 return state.uid===uid?{...state,loading:!!uid&&!state.access&&!state.error}:{access:null,error:'',loading:!!uid};
}
