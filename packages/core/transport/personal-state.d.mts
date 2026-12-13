export function newerPersonal<T extends {version:number}>(current:T|null,incoming:T):T;
export function personalMatches(personal:{epoch:number;match:number}|null,board:{epoch:number;match:number}|null):boolean;
export function receiptCoversBoard(personal:{epoch:number;match:number}|null,board:{epoch:number;match:number}|null):boolean;
