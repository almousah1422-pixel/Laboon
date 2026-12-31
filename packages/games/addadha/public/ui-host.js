import {gameFetch} from './transport.js';
import {gameApi,adminApi} from './paths.js';
import {actionCardIcon} from './identity-ui.js';
export const $=s=>document.querySelector(s);
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const btn=(label,action,cls='',disabled=false)=>`<button class="${cls}" data-action="${action}" ${disabled?'disabled':''}>${label}</button>`;
export async function api(p,body,raw=false,signal){const r=await gameFetch((document.body.dataset.adminShell==='true'?adminApi:gameApi)+p,{signal,method:body===undefined?'GET':'POST',headers:body===undefined?{}:{'Content-Type':raw?'application/octet-stream':'application/json'},body:body===undefined?undefined:raw?body:JSON.stringify(body)});const data=await r.json();if(!r.ok)throw Object.assign(Error(data.error||'تعذر تنفيذ الطلب'),{status:r.status});return data}
export function toast(text){const el=$('#toast');el.textContent=text;el.style.display='block';setTimeout(()=>el.style.display='none',4000)}
export function modal(html){$('#modalBody').innerHTML=html;if(!$('#modal').open)$('#modal').showModal();$('#modal').scrollTop=0}
export function initDialog(){$('#closeModal').onclick=()=>$('#modal').close();$('#modal').onclick=e=>{if(e.target===$('#modal'))$('#modal').close()}}
export function cardHTML(c){return `<article class="action-card ${c.type==='attack'?'attack':''}"><small>${c.type==='attack'?'هجومية':'مساعدة'}</small><span class="symbol">${actionCardIcon(c)}</span><h3>${esc(c.name)}</h3><p>${esc(c.description)}</p></article>`}
