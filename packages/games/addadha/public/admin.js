import {$,esc,btn,api,toast,modal,initDialog,cardHTML} from './ui-host.js';
import {createContentManager} from './content-manager.js';
export async function mountAddadhaContentAdmin({container,principal,request=api,ui={}}){
 if(principal?.role!=='admin')throw Error('صلاحية المدير مطلوبة');
 const refreshCatalog=()=>request('/catalog'),catalog=await refreshCatalog();
 ui.signal?.throwIfAborted();
 const manager=createContentManager({$,esc,btn,toast,modal,cardHTML,...ui,app:container,me:{user:principal},catalog,adminMode:true,api:request,refreshCatalog,onHome:ui.onHome});manager.manage();return manager;
}
if(typeof document!=='undefined'&&document.body.dataset.adminShell==='true'){initDialog();api('/me').then(({user})=>mountAddadhaContentAdmin({container:$('#app'),principal:user})).catch(e=>{$('#app').innerHTML=`<p role="alert">${esc(e.message)}</p>`})}
