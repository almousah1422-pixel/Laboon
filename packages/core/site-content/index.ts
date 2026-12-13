import {publicValue,bootstrapValue,invalidatePublic} from '../public-cache';
import {getIdentityFirebase} from '../firebase';
import {authController} from '../auth';
import type {SiteContent,SiteDocument,SiteUpdate} from '../../shared-types/site-content';
import {normalizeSiteTheme} from '../../shared-types/brand-theme';
function compatible(content:SiteContent):SiteContent{const sections=content.sections.includes('hero')?[...content.sections]:['hero' as const,...content.sections];if(!sections.includes('about'))sections.splice(sections.indexOf('hero')+1,0,'about');return {...content,theme:normalizeSiteTheme(content.theme),hiddenSections:content.hiddenSections??[],sections};}
export const getPublicSiteContent=()=>publicValue('content',async()=>{const boot=bootstrapValue<SiteContent>('content');if(boot)return compatible(boot);const services=await getIdentityFirebase();await services.ensureAppCheck();return compatible((await services.functionsApi.httpsCallable<Record<string,never>,{content:SiteContent}>(services.functions,'getPublicSiteContent')({})).data.content);});
export async function getAdminSiteContent(){const value=await authController.request<SiteDocument>('getAdminSiteContent');return {...value,content:compatible(value.content)};}
export const updateSiteContent=(input:SiteUpdate)=>authController.request<SiteDocument>('updateSiteContent',{...input}).then(value=>{invalidatePublic();return value;});

export const uploadSiteImage=(base64:string,contentType:string,onProgress:(percent:number)=>void)=>authController.requestWithProgress<{url:string}>('uploadSiteImage',{base64,contentType},onProgress);
export const deleteSiteImage=(url:string)=>authController.request<{deleted:boolean}>('deleteSiteImage',{url});
