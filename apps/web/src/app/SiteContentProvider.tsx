import {createContext,useCallback,useContext,useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {getPublicSiteContent} from '../../../../packages/core/site-content';
import {authError} from '../../../../packages/core/auth';
import type {SiteContent} from '../../../../packages/shared-types/site-content';
import {createDefaultSiteTheme,siteThemeCssVars} from '../../../../packages/shared-types/brand-theme';
import {readSiteVisuals,rememberSiteVisuals} from '../styles/site-visual-cache';
interface State {content:SiteContent|null;error:string;refresh:()=>Promise<void>}
const Context=createContext<State>({content:null,error:'',refresh:async()=>{}});
export const useSiteContent=()=>useContext(Context);
export function SiteContentProvider({children}:{children:ReactNode}){
 const [content,setContent]=useState<SiteContent|null>(null),[error,setError]=useState('');const version=useRef(0);
 const refresh=useCallback(async()=>{const current=++version.current;try{const value=await getPublicSiteContent();if(current===version.current){setContent(value);setError('');}}catch(e){if(current===version.current)setError(authError(e));}},[]);
 useEffect(()=>{void refresh();const timer=window.setInterval(()=>{if(document.visibilityState==='visible')void refresh();},60_000);return()=>{version.current++;clearInterval(timer);};},[refresh]);
 useLayoutEffect(()=>{const root=document.documentElement;const vars=siteThemeCssVars(content?.theme||readSiteVisuals().theme||createDefaultSiteTheme());if(content)rememberSiteVisuals(content);for(const [key,value] of Object.entries(vars))root.style.setProperty(key,value);return()=>{for(const key of Object.keys(vars))root.style.removeProperty(key);};},[content?.theme]);
 return <Context.Provider value={{content,error,refresh}}>{children}</Context.Provider>;
}
