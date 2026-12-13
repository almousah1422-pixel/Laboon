import {createRoomIdentityConnector} from '../../../core/transport/room-identity.mjs';
import {createSingleFlight} from '../../../core/transport/single-flight.mjs';
import {timed} from '../../../core/performance';
import { environment, getFirebase, getGuestFirebase } from "../../../core/firebase";
import type { Board, Decision, Personal, RoomMode } from "../functions/src/protocol.ts";
import { AppError } from "./strings";

export const url = new URL(location.href);
const screen = url.searchParams.has("screen");
export const previewRoute = url.searchParams.has("preview");
const roomCode = (url.searchParams.get("room") ?? "").toUpperCase();
const invitationRoute = url.searchParams.has("room") && !screen && !previewRoute;
const legacyGuestKey = "al-taghia-legacy-guest";
const roomKeyBase = "al-taghia-room-";
const readContext = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const legacyRoom = readContext(roomKeyBase + "player");
const legacyGuest = readContext(legacyGuestKey) === "1";
const prefix = previewRoute ? "preview" : screen ? "display" :
  invitationRoute ? (legacyRoom && legacyRoom === roomCode ? "player" : "guest") :
    legacyGuest ? "organizer" : "player";
export const configured=Boolean(environment.firebase.projectId&&environment.firebase.apiKey&&environment.firebase.appId&&environment.firebase.authDomain&&environment.functionsRegion);
const services=invitationRoute&&prefix==='guest'?await getGuestFirebase():await getFirebase();
const {auth,db,functions,authApi,functionsApi}=services;
export {db};
export const firestoreApi=services.firestoreApi;
// This document owns its SDK instances. Disposal never signs out the shared
// persisted identity and never runs when the browser merely backgrounds it.
export async function disposeGameServices(){
 await firestoreApi.terminate(db);
 const {deleteApp}=await import('firebase/app');
 await deleteApp(services.app);
}
function bounded<T>(run: () => Promise<T>, timeout: number): Promise<T> {
  if (!navigator.onLine) return Promise.reject(new AppError("unavailable"));
  return new Promise((resolve, reject) => {
    const offline = () => finish(() => reject(new AppError("unavailable")));
    const timer = window.setTimeout(() => finish(() => reject(new AppError("deadline-exceeded"))), timeout);
    function finish(complete: () => void) {
      window.clearTimeout(timer);
      window.removeEventListener("offline", offline);
      complete();
    }
    window.addEventListener("offline", offline, { once: true });
    Promise.resolve().then(run).then(
      value => finish(() => resolve(value)), error => finish(() => reject(error))
    );
  });
}

let authReady:Promise<void>|undefined;
const connectIdentity=createRoomIdentityConnector({
 ready:()=>authReady??=new Promise<void>(resolve=>{let stop=()=>{};stop=authApi.onAuthStateChanged(auth,()=>{stop();resolve();});}),
 user:()=>auth.currentUser,
 needsGuest:user=>Boolean(roomCode&&(invitationRoute&&prefix==='guest'||!user||user.isAnonymous)),
 issue:async()=>{const {device}=credentials(roomCode);return(await functionsApi.httpsCallable<{code:string;device:string},{uid:string;token:string}>(functions,'alTaghiaIssueGuestIdentity')({code:roomCode,device})).data;},
 signIn:async token=>(await authApi.signInWithCustomToken(auth,token)).user,
 unauthenticated:()=>new AppError('auth')
});
export function connect(){
 if(!configured)return Promise.reject(new AppError('config'));
 return bounded(connectIdentity,12_000);
}

const hex = (size: number) => Array.from(crypto.getRandomValues(new Uint8Array(size)), b => b.toString(16).padStart(2, "0")).join("");
export function operationId() {
  const s = hex(16);
  return s.slice(0, 8) + "-" + s.slice(8, 12) + "-4" + s.slice(13, 16) + "-8" + s.slice(17, 20) + "-" + s.slice(20);
}
export const roomKey = roomKeyBase + prefix + (prefix === "guest" ? ":" + roomCode : "");

export function rememberRoom(code: string, mode: Session["mode"]) {
  localStorage.setItem(roomKey, code);
  if (prefix === "player" && mode === "player") localStorage.setItem(legacyGuestKey, "1");
}
function stored(storage: Storage, key: string, make: () => string) {
  const saved = storage.getItem(key);
  if (saved) return saved;
  const value = make();
  storage.setItem(key, value);
  return value;
}
let identity: { device: string; tab: string } | undefined;
export function credentials(code: string) {
  try {
    identity ??= {
      device: stored(localStorage, "al-taghia-device-" + prefix, () => hex(32)),
      tab: stored(sessionStorage, "al-taghia-tab-" + prefix, operationId)
    };
    return { code, ...identity };
  } catch {
    throw new AppError("storage-unavailable");
  }
}

export interface Session { code: string; seat: string | null; mode: "host" | "player" | "screen"; nextSequence: number; lastOperation?:string|null; board: Board }
type Credentials = ReturnType<typeof credentials>;
const singleFlight=createSingleFlight();
const call = <I, O>(name: string) => async (input: I) =>
  timed("game."+name,()=>bounded(async () => {
    await connect();
    let sessionSecret:string|undefined;
    try{const session=JSON.parse(localStorage.getItem(`laboon:${environment.projectId}:session`)||'null');if(session?.uid===auth.currentUser?.uid&&typeof session.secret==='string')sessionSecret=session.secret;}catch{}
    const payload={...input,...(sessionSecret?{sessionSecret}:{})} as I & {sessionSecret?:string};
    const run=async()=>(await functionsApi.httpsCallable<I & {sessionSecret?:string}, O>(functions, name, { timeout: 24_000 })(payload)).data;
    return ["alTaghiaEnterRoom","alTaghiaHeartbeat","alTaghiaReadPersonal","alTaghiaReadRoom"].includes(name)
      ? singleFlight(name+":"+auth.currentUser?.uid+":"+JSON.stringify(payload),run) : run();
  }, 24_000));
export const api = {
  create: async(input:{name:string;playing:boolean;mode:RoomMode;device:string;tab:string})=>{
    const operation=stored(sessionStorage,'al-taghia-create-operation',operationId);
    const result=await call<typeof input&{operationId:string},Session>('alTaghiaCreateRoom')({...input,operationId:operation});
    sessionStorage.removeItem('al-taghia-create-operation');return result;
  },
  enter: call<Credentials & { name?: string; screenKey?: string; hostPhoneKey?: string; guest?: boolean }, Session>("alTaghiaEnterRoom"),
  heartbeat: call<Credentials, { closed: boolean }>("alTaghiaHeartbeat"),
  room: call<Credentials, { board: Board; presence: Record<string, number> }>("alTaghiaReadRoom"),
  screenPass: call<Credentials, { key: string }>("alTaghiaScreenPass"),
  previewPass: call<Credentials, { key: string }>("alTaghiaPreviewPass"),
  preview: call<{ code: string; key: string }, { board: Board; online: string[] }>("alTaghiaReadPreview"),
  hostPhonePass: call<Credentials, { key: string }>("alTaghiaHostPhonePass"),
  personal: call<Credentials & {epoch?:number}, Personal>("alTaghiaReadPersonal"),
  act: call<Credentials & { decision: Decision; epoch: number; version: number; id: string; sequence: number }, { version: number; sequence: number; personal?:Personal }>("alTaghiaAct")
};

export async function lockRoom(uid: string, code: string) {
  if (!navigator.locks) return () => {};
  let abandoned = false;
  let unlock: (() => void) | undefined;
  try {
    return await bounded(() => new Promise<() => void>((resolve, reject) => {
      void navigator.locks.request("al-taghia:" + uid + ":" + code, { ifAvailable: true }, lock => {
        if (abandoned) return;
        if (!lock) { reject(new AppError("busy")); return; }
        return new Promise<void>(release => { unlock = release; resolve(release); });
      }).catch(reject);
    }), 3_000);
  } catch (e) {
    abandoned = true;
    unlock?.();
    throw e;
  }
}

let networkFlight:Promise<void>|undefined;
export function restartRoomNetwork(){
 const flight=networkFlight??=(async()=>{try{await firestoreApi.disableNetwork(db);}finally{await firestoreApi.enableNetwork(db);}})().finally(()=>{networkFlight=undefined;});
 return timed('game.firestoreRestart',()=>bounded(()=>flight,5000));
}
