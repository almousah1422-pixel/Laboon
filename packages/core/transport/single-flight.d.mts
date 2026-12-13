export function createSingleFlight():<T>(key:string,run:()=>Promise<T>)=>Promise<T>;
