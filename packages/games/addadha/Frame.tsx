import {useEffect,useRef,useState} from 'react';
import {authController} from '../../core/auth';
import {environment} from '../../core/firebase';
import {Alert,Button,LoadingState} from '../../design-system';
import './frame.css';

export function AddadhaFrame({scope}:{scope:'play'|'admin'}){
  return environment.emulators?<LocalFrame scope={scope}/>:<DevelopmentFrame scope={scope}/>;
}
function EmbeddedFrame({scope,frame}:{scope:'play'|'admin';frame?:React.Ref<HTMLIFrameElement>}){
  return <iframe ref={frame} className="addadha-frame" title={scope==='admin'?'إدارة محتوى عدّدها':'لعبة عدّدها'} src={scope==='admin'?'/__addadha/admin':'/__addadha/'} allow="clipboard-write; fullscreen"/>;
}
function DevelopmentFrame({scope}:{scope:'play'|'admin'}){
  const frame=useRef<HTMLIFrameElement>(null);
  const [listening,setListening]=useState(false);
  useEffect(()=>{
    let active=true;
    async function authorize(event:MessageEvent){
      const target=frame.current?.contentWindow;
      if(!target||event.source!==target||event.origin!==location.origin||
        event.data?.type!=='addadha:credentials'||typeof event.data.id!=='string')return;
      const id=event.data.id;
      const headers=await authController.addadhaDevelopmentHeaders().catch(()=>null);
      if(active&&frame.current?.contentWindow===target)target.postMessage({type:'addadha:authorization',id,headers},location.origin);
    }
    window.addEventListener('message',authorize);
    setListening(true);
    return()=>{active=false;window.removeEventListener('message',authorize);};
  },[]);
  return listening?<EmbeddedFrame scope={scope} frame={frame}/>:<LoadingState label="جارٍ فتح عدّدها…"/>;
}
function LocalFrame({scope}:{scope:'play'|'admin'}){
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
  return <EmbeddedFrame scope={scope}/>;
}
