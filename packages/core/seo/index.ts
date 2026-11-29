import {authController} from '../auth';
import {getFirebase} from '../firebase';
import type {SeoDocument,SeoSettings,SeoUpdate} from '../../shared-types/seo';
async function call<T>(name:string,data:Record<string,unknown>={}){const services=await getFirebase();return(await services.functionsApi.httpsCallable<Record<string,unknown>,T>(services.functions,name)(data)).data;}
export const getPublicSeoSettings=()=>call<{settings:SeoSettings}>('getPublicSeoSettings');
export const getAdminSeoSettings=()=>authController.request<SeoDocument>('getAdminSeoSettings');
export const updateSeoSettings=(input:SeoUpdate)=>authController.request<SeoDocument>('updateSeoSettings',{...input});
