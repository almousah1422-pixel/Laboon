import {useEffect,useRef,useState} from 'react';
import {authController} from '../../core/auth';
import {environment} from '../../core/firebase';
import {Alert,Button,Card,LinkButton,LoadingState} from '../../design-system';
import {mountAddadhaContentAdmin} from './public/admin.js';
import {adminApi} from './public/paths.js';
import './admin-laboon.css';

function adminButton(label:string,action:string,classes='',disabled=false){
  const style=classes.includes('primary')?'primary':'secondary';
  const current=action.startsWith('tab:')&&classes.includes('active');
  return `<button type="button" class="ds-button ds-button--${style} ${classes}" data-action="${action}" ${current?'aria-current="page"':''} ${disabled?'disabled':''}>${label}</button>`;
}

export default function AdminAddadha(){
  const root=useRef<HTMLDivElement>(null);
  const content=useRef<HTMLDivElement>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const dialogBody=useRef<HTMLDivElement>(null);
  const [attempt,setAttempt]=useState(0);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');

  useEffect(()=>{
    const host=root.current!;
    const panel=content.current!;
    const modal=dialog.current!;
    const body=dialogBody.current!;
    const abort=new AbortController();
    let localSession:Promise<void>|undefined;
    let refreshAt=0;
    let noticeTimer:ReturnType<typeof setTimeout>|undefined;

    async function accessHeaders(){
      if(!environment.emulators)return authController.addadhaDevelopmentHeaders();
      if(Date.now()>=refreshAt){
        localSession??=authController.openLocalAddadha('admin',abort.signal)
          .then(()=>{refreshAt=Date.now()+10*60_000;})
          .finally(()=>{localSession=undefined;});
        await localSession;
      }
      return {};
    }
    async function request(path:string,payload?:unknown,raw=false){
      const endpoint=new URL(adminApi+path,location.origin);
      if(!endpoint.pathname.startsWith(adminApi+'/'))throw Error('مسار إدارة عدّدها غير صالح.');
      const headers=await accessHeaders();
      if(payload!==undefined)headers['Content-Type']=raw?'application/octet-stream':'application/json';
      const response=await fetch(endpoint,{method:payload===undefined?'GET':'POST',headers,
        body:payload===undefined?undefined:raw?payload as ArrayBuffer:JSON.stringify(payload),
        cache:'no-store',redirect:'error',signal:abort.signal});
      if(path==='/excel/template'&&response.ok)return response;
      const result=await response.json().catch(()=>null);
      if(!response.ok||!result)throw Error(result?.error||'تعذّر إكمال الطلب.');
      return result;
    }
    function toast(text:string){
      if(abort.signal.aborted)return;
      clearTimeout(noticeTimer);
      setNotice(text);
      noticeTimer=setTimeout(()=>setNotice(''),5000);
    }
    async function mount(){
      try{
        const {user}=await request('/me');
        if(abort.signal.aborted)return;
        await mountAddadhaContentAdmin({
          container:panel,principal:user,request,
          ui:{
            $:(selector:string)=>host.querySelector(selector),
            all:(selector:string)=>host.querySelectorAll(selector),
            hideHeading:true,signal:abort.signal,
            btn:adminButton,toast,
            modal:(html:string)=>{
              body.innerHTML=html;
              const title=body.querySelector('h2');
              if(title)title.id='addadha-dialog-title';
              if(!modal.open)modal.showModal();
              modal.scrollTop=0;
            },
            downloadTemplate:()=>request('/excel/template'),
          },
        });
      }catch(error){
        if(!abort.signal.aborted)setError(error instanceof Error?error.message:'تعذّر فتح إدارة عدّدها.');
      }finally{
        if(!abort.signal.aborted)setLoading(false);
      }
    }
    void mount();
    return()=>{
      abort.abort();
      clearTimeout(noticeTimer);
      panel.replaceChildren();
      if(modal.open)modal.close();
      body.replaceChildren();
    };
  },[attempt]);

  return <section className="page">
    <div className="page-heading">
      <p className="eyebrow">إدارة الألعاب</p>
      <h1>إدارة محتوى عدّدها</h1>
      <div className="actions">
        <LinkButton to="/admin/games/addadha" variant="secondary">بيانات اللعبة</LinkButton>
        <LinkButton to="/admin/games" variant="quiet">إدارة الألعاب</LinkButton>
      </div>
    </div>
    <div className="addadha-admin" ref={root}>
      {loading&&<LoadingState label="جارٍ تحميل محتوى عدّدها…"/>}
      {error&&<div className="stack"><Alert tone="error">{error}</Alert><Button onClick={()=>{setError('');setLoading(true);setAttempt(value=>value+1);}}>إعادة المحاولة</Button></div>}
      <div hidden={loading||!!error}><Card><div ref={content}/></Card></div>
      <dialog id="modal" className="ds-dialog addadha-admin__dialog" ref={dialog} aria-labelledby="addadha-dialog-title" onClick={event=>{if(event.target===event.currentTarget)event.currentTarget.close();}}>
        <div className="addadha-admin__dialog-actions">
          <Button type="button" variant="quiet" aria-label="إغلاق النافذة" onClick={()=>dialog.current?.close()}>إغلاق</Button>
        </div>
        <div ref={dialogBody}/>
      </dialog>
      <div className="addadha-admin__notice" role="status">{notice&&<Alert>{notice}</Alert>}</div>
    </div>
  </section>;
}
