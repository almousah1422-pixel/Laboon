export function startRoomSync<B extends {version:number}>(options:{
 subscribeBoard(next:(snapshot:{fromCache:boolean;exists:boolean;board:B})=>void,error:(error:unknown)=>void):()=>void;
 subscribePresence(next:(snapshot:{fromCache:boolean;presence:Record<string,number>})=>void,error:(error:unknown)=>void):()=>void;
 readRoom():Promise<{board:B;presence:Record<string,number>}>;retryable(error:unknown):boolean;
 onBoard(board:B):void;onPresence(presence:Record<string,number>):void;onIssue(error:unknown|null):void;onSyncing(value:boolean):void;
 event?(name:string,fields?:{error?:unknown}):void;setTimer?:typeof setTimeout;clearTimer?:typeof clearTimeout;random?:()=>number;
}):()=>void;
