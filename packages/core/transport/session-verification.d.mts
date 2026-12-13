export function setSessionVerified(source:'session'|'access',verified:boolean):void;
export function sessionVerified():boolean;
export function watchSessionVerification(callback:(verified:boolean)=>void):()=>void;
