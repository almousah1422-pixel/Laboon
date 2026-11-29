import { environment, getFirebase, getGuestFirebase } from "../../../core/firebase";
import type { Board, Decision, Personal, RoomMode } from "../functions/src/protocol.ts";
import { AppError } from "./strings";

export const url = new URL(location.href);
const screen = url.searchParams.has("screen");
export const previewRoute = url.searchParams.has("preview");
const roomCode = (url.searchParams.get("room") ?? "").toUpperCase();
const invitationRoute = url.searchParams.has("room") && !screen && !previewRoute;
const legacyGuestKey = "secret-hitler-legacy-guest";
const roomKeyBase = "secret-hitler-room-";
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

let connecting: Promise<string> | undefined;
export function connect() {
  if (!configured) return Promise.reject(new AppError("config"));
  return bounded(() => connecting ??= (async () => {
    await new Promise<void>(resolve=>{let stop=()=>{};stop=authApi.onAuthStateChanged(auth,()=>{stop();resolve();});});
    let user=auth.currentUser;
    if(roomCode&&(invitationRoute&&prefix==='guest'||!user||user.isAnonymous)){
      const {device}=credentials(roomCode);
      const guest=await functionsApi.httpsCallable<{code:string;device:string},{uid:string;token:string}>(functions,"secretHitlerIssueGuestIdentity")({code:roomCode,device});
      user=(await authApi.signInWithCustomToken(auth,guest.data.token)).user;
    }
    if(!user)throw new AppError("auth");
    await user.getIdToken();
    return user.uid;
  })().finally(() => { connecting = undefined; }), 12_000);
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
      device: stored(localStorage, "secret-hitler-device-" + prefix, () => hex(32)),
      tab: stored(sessionStorage, "secret-hitler-tab-" + prefix, operationId)
    };
    return { code, ...identity };
  } catch {
    throw new AppError("storage-unavailable");
  }
}

export interface Session { code: string; seat: string | null; mode: "host" | "player" | "screen"; nextSequence: number; board: Board }
type Credentials = ReturnType<typeof credentials>;
const call = <I, O>(name: string) => async (input: I) =>
  bounded(async () => {
    await connect();
    let sessionSecret:string|undefined;
    try{const session=JSON.parse(localStorage.getItem(`laboon:${environment.projectId}:session`)||'null');if(session?.uid===auth.currentUser?.uid&&typeof session.secret==='string')sessionSecret=session.secret;}catch{}
    const payload={...input,...(sessionSecret?{sessionSecret}:{})} as I & {sessionSecret?:string};
    return(await functionsApi.httpsCallable<I & {sessionSecret?:string}, O>(functions, name, { timeout: 24_000 })(payload)).data;
  }, 24_000);
export const api = {
  create: async(input:{name:string;playing:boolean;mode:RoomMode;device:string;tab:string})=>{
    const operation=stored(sessionStorage,'secret-hitler-create-operation',operationId);
    const result=await call<typeof input&{operationId:string},Session>('secretHitlerCreateRoom')({...input,operationId:operation});
    sessionStorage.removeItem('secret-hitler-create-operation');return result;
  },
  enter: call<Credentials & { name?: string; screenKey?: string; hostPhoneKey?: string; guest?: boolean }, Session>("secretHitlerEnterRoom"),
  heartbeat: call<Credentials, { closed: boolean }>("secretHitlerHeartbeat"),
  room: call<Credentials, { board: Board; presence: Record<string, number> }>("secretHitlerReadRoom"),
  screenPass: call<Credentials, { key: string }>("secretHitlerScreenPass"),
  previewPass: call<Credentials, { key: string }>("secretHitlerPreviewPass"),
  preview: call<{ code: string; key: string }, { board: Board; online: string[] }>("secretHitlerReadPreview"),
  hostPhonePass: call<Credentials, { key: string }>("secretHitlerHostPhonePass"),
  personal: call<Credentials, Personal>("secretHitlerReadPersonal"),
  act: call<Credentials & { decision: Decision; epoch: number; version: number; id: string; sequence: number }, { version: number; sequence: number }>("secretHitlerAct")
};

export async function lockRoom(uid: string, code: string) {
  if (!navigator.locks) return () => {};
  let abandoned = false;
  let unlock: (() => void) | undefined;
  try {
    return await bounded(() => new Promise<() => void>((resolve, reject) => {
      void navigator.locks.request("secret-hitler:" + uid + ":" + code, { ifAvailable: true }, lock => {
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
