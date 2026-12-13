import {bootstrapValue} from '../../../../packages/core/public-cache';
import {createContext,useCallback,useContext,useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {getPublicSiteContent} from '../../../../packages/core/site-content';
import {authError} from '../../../../packages/core/auth';
import type {SiteContent} from '../../../../packages/shared-types/site-content';
import {createDefaultSiteTheme,siteThemeCssVars} from '../../../../packages/shared-types/brand-theme';
import {readSiteVisuals,rememberSiteVisuals} from '../styles/site-visual-cache';
interface State {content:SiteContent|null;error:string;refresh:()=>Promise<void>}
const Context=createContext<State>({content:null,error:'',refresh:async()=>{}});
export const useSiteContent=()=>useContext(Context);
export function SiteContentProvider({children,initialContent}:{children:ReactNode;initialContent?:SiteContent}){
 const [content,setContent]=useState<SiteContent|null>(()=>initialContent??bootstrapValue<SiteContent>('content',typeof document!=='undefined'&&document.getElementById('root')?.dataset.laboonSsr==='home'?Infinity:30_000)??null),[error,setError]=useState('');const version=useRef(0);const alive=useRef(true);const flight=useRef<Promise<void>|null>(null);
 const refresh=useCallback(()=>{if(flight.current)return flight.current;const current=++version.current;const work=(async()=>{try{const value=await getPublicSiteContent();if(alive.current&&current===version.current){setContent(previous=>JSON.stringify(previous)===JSON.stringify(value)?previous:value);setError('');}}catch(e){if(alive.current&&current===version.current)setError(authError(e));}})().finally(()=>{flight.current=null;});flight.current=work;return work;},[]);
 useEffect(()=>{alive.current=true;void refresh();const timer=window.setInterval(()=>{if(document.visibilityState==='visible')void refresh();},60_000);return()=>{alive.current=false;clearInterval(timer);};},[refresh]);
 useLayoutEffect(()=>{const root=document.documentElement;const vars=siteThemeCssVars(content?.theme||readSiteVisuals().theme||createDefaultSiteTheme());if(content)rememberSiteVisuals(content);for(const [key,value] of Object.entries(vars))root.style.setProperty(key,value);return()=>{for(const key of Object.keys(vars))root.style.removeProperty(key);};},[content?.theme]);
 return <Context.Provider value={{content,error,refresh}}>{children}</Context.Provider>;
}
