// Compatibility adapters: one implementation owns all session locks and debits.
import {createGameSession,authorizeActiveGameSession,finishGameSession} from './game-session-service';
import type {GameSessionView} from '../../packages/shared-types/game-sessions.js' with {"resolution-mode":"import"};
import type {MatchPermit} from '../../packages/shared-types/subscriptions.js' with {"resolution-mode":"import"};
function permit(view:GameSessionView):MatchPermit{return{matchId:view.sessionId,gameId:view.gameId,startedAt:view.startedAt!,expiresAt:view.expiresAt,status:view.status as MatchPermit['status']};}
export async function beginMatch(uid:string,secret:unknown,input:{gameId?:unknown;operationId?:unknown}){return permit(await createGameSession(uid,secret,input,'direct'));}
export async function authorizeMatch(uid:string,secret:unknown,matchId:string){return permit(await authorizeActiveGameSession(uid,secret,matchId,true));}
export async function completeMatch(uid:string,secret:unknown,matchId:string){return permit(await finishGameSession(uid,secret,{sessionId:matchId,action:'complete'}));}
