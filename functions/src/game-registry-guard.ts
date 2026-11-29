import {gameRegistry} from './generated/game-registry';
// Compiled games may be retired without deleting subscriptions or history.
// Legacy internal fixtures have no registryManaged marker and remain testable.
export const runtimeRegistered=(id:string,data:FirebaseFirestore.DocumentData|undefined)=>data?.registryManaged!==true||gameRegistry.some(def=>def.id===id);
