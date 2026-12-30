import {useEffect,useState} from 'react';
import {authController} from '../../core/auth';
import {Alert,Button,LoadingState} from '../../design-system';
import './frame.css';

export function AddadhaFrame({scope}:{scope:'play'|'admin'}){
  const [attempt,setAttempt]=useState(0);
  const [ready,setReady]=useState(false);
  const [error,setError]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    let timer:ReturnType<typeof setTimeout>|undefined;
    async function connect(){
      try{
        await authController.openLocalAddadha(scope,controller.signal);
        if(controller.signal.aborted)return;
        setReady(true);
        timer=setTimeout(()=>void connect(),10*60_000);
      }catch(error){
        if(controller.signal.aborted)return;
        setReady(false);
        setError(error instanceof Error?error.message:'تعذّر فتح عدّدها.');
      }
    }
    void connect();
    return()=>{controller.abort();clearTimeout(timer);};
  },[scope,attempt]);
  if(error)return <section className="page"><Alert tone="error">{error}</Alert><Button onClick={()=>{setError('');setAttempt(current=>current+1);}}>إعادة المحاولة</Button></section>;
  if(!ready)return <LoadingState label="جارٍ فتح عدّدها…"/>;
  return <iframe className="addadha-frame" title={scope==='admin'?'إدارة محتوى عدّدها':'لعبة عدّدها'} src={scope==='admin'?'/__addadha/admin':'/__addadha/'} allow="clipboard-write; fullscreen"/>;
}
