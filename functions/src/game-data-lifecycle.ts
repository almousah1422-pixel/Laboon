import {gameRegistry} from './generated/game-registry';
import {gameDataPolicy} from './game-data-policy';
export const policyForNewGameSession=(gameId:string)=>gameDataPolicy(gameRegistry.find(game=>game.id===gameId)?.dataRetention);
