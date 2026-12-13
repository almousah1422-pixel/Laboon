export const RELEASE:string;
export function safeError(error:unknown):{code:string;kind:string};
export function isTransient(error:unknown):boolean;
export function createDiagnostics(options:{enabled?:boolean;surface:string;storage?:Pick<Storage,'getItem'|'setItem'|'removeItem'>;now?:()=>number}):{read():Array<{at:number;event:string;surface:string;release:string;[key:string]:unknown}>;record(event:string,fields?:Record<string,unknown>):void;clear():void};
