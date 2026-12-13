import {environment} from '../../../../packages/core/firebase';
import {playModules} from '../../../../packages/core/game-registry/loaders';
const flights=new Map<string,Promise<void>>();
export const loadGameModulePage=()=>import('../pages/GameModulePage').then(module=>({default:module.GameModulePage}));
// Static, registered code only. Never render a component or fetch account/room data.
export function preloadGameEntry(id:string):Promise<void>{
 if(environment.projectId!=='laboon-dev-dmm-2026'&&!(environment.emulators&&environment.projectId==='demo-laboon-local'))return Promise.resolve();
 const loader=playModules[id];if(!loader)return Promise.resolve();
 const saved=flights.get(id);if(saved)return saved;
 const flight=Promise.all([loadGameModulePage(),loader()]).then(()=>{}).catch(error=>{if(flights.get(id)===flight)flights.delete(id);throw error;});flights.set(id,flight);return flight;
}
