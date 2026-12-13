import {publicValue,bootstrapValue,invalidatePublic} from '../public-cache';
import {authController} from '../auth';
import {getIdentityFirebase} from '../firebase';
import type {SeoDocument,SeoSettings,SeoUpdate} from '../../shared-types/seo';
async function call<T>(name:string,data:Record<string,unknown>={}){const services=await getIdentityFirebase();await services.ensureAppCheck();return(await services.functionsApi.httpsCallable<Record<string,unknown>,T>(services.functions,name)(data)).data;}
export const getPublicSeoSettings=()=>publicValue('seo',async()=>bootstrapValue<{settings:SeoSettings}>('seo')??await call<{settings:SeoSettings}>('getPublicSeoSettings'));
export const getAdminSeoSettings=()=>authController.request<SeoDocument>('getAdminSeoSettings');
export const updateSeoSettings=(input:SeoUpdate)=>authController.request<SeoDocument>('updateSeoSettings',{...input}).then(value=>{invalidatePublic();return value;});
