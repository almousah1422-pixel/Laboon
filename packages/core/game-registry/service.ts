import {publicValue,peekPublicValue,bootstrapValue,invalidatePublic} from '../public-cache';
import {authController} from '../auth';
import {getIdentityFirebase} from '../firebase';
import type {ManagedGame,GameUpdateInput,PublicGame,PublicGamePage} from '../../shared-types/games';
async function publicCall<T>(name:string,data:Record<string,unknown>){const services=await getIdentityFirebase();await services.ensureAppCheck();return(await services.functionsApi.httpsCallable<Record<string,unknown>,T>(services.functions,name)(data)).data;}
export const initialPublicGames=()=>peekPublicValue<PublicGamePage>('catalogue:first')??bootstrapValue<PublicGamePage>('catalogue');
export const listPublicGames=(cursor?:string)=>publicValue<PublicGamePage>(cursor?'catalogue:after:'+cursor:'catalogue:first',async()=>!cursor&&bootstrapValue<PublicGamePage>('catalogue')||await publicCall<PublicGamePage>('listPublicGames',cursor?{cursor}:{}));
export const initialPublicGame=(gameId:string)=>peekPublicValue<PublicGame>('game:'+gameId)??bootstrapValue<Record<string,PublicGame>>('games')?.[gameId]??initialPublicGames()?.items.find(game=>game.id===gameId);
export const getPublicGame=(gameId:string)=>publicValue('game:'+gameId,async()=>initialPublicGame(gameId)??await publicCall<PublicGame>('getPublicGame',{gameId}));
export const listAdminGames=()=>authController.request<{items:ManagedGame[]}>('listAdminGames');
export const getAdminGame=(gameId:string)=>authController.request<ManagedGame>('getAdminGame',{gameId});
export const updateAdminGame=(input:GameUpdateInput)=>authController.request<ManagedGame>('updateAdminGame',{...input}).then(value=>{invalidatePublic();return value;});
export const getPlayableGame=(gameId:string)=>authController.request<PublicGame>('getPlayableGame',{gameId});
export const uploadGameCover=(gameId:string,base64:string,contentType:string)=>authController.request<{url:string}>('uploadGameCover',{gameId,base64,contentType});
export const deleteGameCover=(gameId:string,url:string)=>authController.request<{deleted:boolean}>('deleteGameCover',{gameId,url});
