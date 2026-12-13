import type {PublicGamePage} from '../../packages/shared-types/games.js' with {"resolution-mode":"import"};
// The HTTP shell may carry only the already-public, bounded catalogue projection.
export async function catalogueBootstrap(project:string|undefined,path:string|undefined,hidden:readonly string[],homeSlug:string,gamesSlug:string,load:()=>Promise<PublicGamePage>):Promise<PublicGamePage|undefined>{
 if(project!=='laboon-dev-dmm-2026'||!path||hidden.includes('games')||/^\/(admin|account|auth|activate|my-games|sessions|play)(\/|$)/.test(path)||!['/','/games',homeSlug,gamesSlug].includes(path))return;
 try{return await load();}catch{return undefined;}// The SPA keeps its normal callable retry path.
}
