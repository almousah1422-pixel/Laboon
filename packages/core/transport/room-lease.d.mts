export function startRoomLease<T>(options:{heartbeat():Promise<unknown>;restore():Promise<T>;retryable(error:unknown):boolean;
 onVerified(value:boolean):void;onRestored(value:T):void;onIssue(error:unknown|null):void;onRecovering?(value:boolean):void;
 event?(name:string,fields?:{error?:unknown}):void;now?:()=>number;setTimer?:typeof setTimeout;clearTimer?:typeof clearTimeout;heartbeatMs?:number;random?:()=>number;
}):{wake(manual?:boolean):void;stop():void;pending():boolean};
