import {authController} from '../auth';
import {getFirebase} from '../firebase';
import type {ManagedGame,GameUpdateInput,PublicGame,PublicGamePage} from '../../shared-types/games';
async function publicCall<T>(name:string,data:Record<string,unknown>){const services=await getFirebase();return(await services.functionsApi.httpsCallable<Record<string,unknown>,T>(services.functions,name)(data)).data;}
export const listPublicGames=(cursor?:string)=>publicCall<PublicGamePage>('listPublicGames',cursor?{cursor}:{});
export const getPublicGame=(gameId:string)=>publicCall<PublicGame>('getPublicGame',{gameId});
export const listAdminGames=()=>authController.request<{items:ManagedGame[]}>('listAdminGames');
export const getAdminGame=(gameId:string)=>authController.request<ManagedGame>('getAdminGame',{gameId});
export const updateAdminGame=(input:GameUpdateInput)=>authController.request<ManagedGame>('updateAdminGame',{...input});
export const getPlayableGame=(gameId:string)=>authController.request<PublicGame>('getPlayableGame',{gameId});
export const uploadGameCover=(gameId:string,base64:string,contentType:string)=>authController.request<{url:string}>('uploadGameCover',{gameId,base64,contentType});
export const deleteGameCover=(gameId:string,url:string)=>authController.request<{deleted:boolean}>('deleteGameCover',{gameId,url});
