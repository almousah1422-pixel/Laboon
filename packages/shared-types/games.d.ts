export interface GameDataRetention {sessionState:'discard-on-end'|'retain';results:'discard-on-end'|'retain'}
export interface GameDefinition {
  id:string;defaultName:string;version:string;playPath:string;adminPath:string;
  type:'single-screen'|'solo'|'teams'|'room'|'multi-device';capabilities:readonly string[];defaultSettings:Readonly<Record<string,unknown>>;dataRetention?:GameDataRetention;developmentOnly?:true;
}
export interface GamePresentation {name:string;description:string;instructions:string;audience:string;imageUrl:string|null;coverImageUrl:string|null;purchaseUrl:string|null;order:number;visible:boolean;enabled:boolean}
export interface PublicGame {id:string;name:string;description:string;instructions:string;audience:string;imageUrl:string|null;coverImageUrl:string|null;purchaseUrl:string|null;enabled:boolean;type:GameDefinition['type']}
export interface ManagedGame extends GamePresentation {id:string;version:string;type:GameDefinition['type'];playPath:string;adminPath:string;revision:number;canEdit:boolean}
export interface PublicGamePage {items:PublicGame[];nextCursor:string|null}
export interface GameUpdateInput {gameId:string;expectedRevision:number;operationId:string;presentation:GamePresentation}
export interface GameModuleProps {gameId:string;sessionId?:string}
