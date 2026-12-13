import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import type { DocumentReference, Transaction } from "firebase-admin/firestore";
import { HttpsError, onCall, type CallableRequest } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { defineString, defineBoolean } from "firebase-functions/params";
import { logger } from "firebase-functions";
import { z } from "zod";
import { addSeat, check, close, decide, GameError, newGame, personal } from "./engine.js";
import type { Game } from "./engine.js";
import { timing } from "./protocol.js";
import type { Decision } from "./protocol.js";
import { catalogue } from "../game-catalogue-service";
import { createGameSessionInTransaction, prepareEngineSessionFinish } from "../game-session-service";
import { validatePlayerSessionInTransaction } from "../session-service";
import {createRoomTurn} from "../room-turn";
import { enforceRequestLimit } from "../request-limits";

if (!getApps().some(app => app.name === "[DEFAULT]")) initializeApp();
const db = getFirestore();
const region = defineString("LABOON_FUNCTIONS_REGION", { default: "europe-west1" });
// Callable endpoints must be reachable at the Cloud Run layer; Firebase Auth
// and App Check are still enforced by the callable runtime and our handlers.
const enforceAppCheck = defineBoolean("LABOON_ENFORCE_APP_CHECK", { default: true });
const options = { region, enforceAppCheck: process.env.FUNCTIONS_EMULATOR === "true" ? false : enforceAppCheck, maxInstances: 15, invoker: "public" as const };
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const codeSchema = z.string().regex(/^[A-HJ-NP-Z2-9]{6}$/);
const deviceSchema = z.string().regex(/^[0-9a-f]{64}$/);
const uuid = z.string().uuid();
const name = z.string().trim().min(1).max(28)
  .refine(s => !/[\p{Cc}\p{Cf}]/u.test(s)).transform(s => s.normalize("NFC"));
const credentials = z.object({ code: codeSchema, device: deviceSchema, tab: uuid, sessionSecret: deviceSchema.optional() });
const simple = [
  "deal", "ready", "start", "advance", "requestVeto", "seen", "pause", "resume", "cancel", "replay", "close"
] as const;
const decision = z.union([
  z.object({ kind: z.enum(simple) }).strict(),
  z.object({ kind: z.enum(["nominate", "target", "remove"]), target: uuid }).strict(),
  z.object({ kind: z.literal("discard"), index: z.number().int().min(0).max(2) }).strict(),
  z.object({ kind: z.enum(["vote", "answerVeto"]), yes: z.boolean() }).strict()
]);
type Cred = z.infer<typeof credentials>;
interface Member {
  deviceHash: string;
  tab: string;
  until: number;
  seat: string | null;
  mode: "host" | "player" | "screen";
  lastOperation: string | null;
  sequence: number;
}
interface Room {
  game: Game;
  hostUid: string;
  screenUid: string | null;
  screenHash: string;
  hostPhoneHash?: string;
  hostAt: number;
  activityAt: number;
  expiresAt: number;
  deleteAt: number | null;
  seatUids: Record<string, string>;
  platformSessionId?: string;
  platformMatchNumber?: number;
}
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const roomRef = (code: string) => db.collection("alTaghiaRooms").doc(code);
const stateRef = (code: string) => roomRef(code).collection("alTaghiaServer").doc("state");
const memberRef = (code: string, uid: string) => roomRef(code).collection("access").doc(uid);
const presenceRef = (code: string, seat: string) => roomRef(code).collection("presence").doc(seat);
const previewRef = (code: string) => roomRef(code).collection("preview").doc("pass");
const hostRef = (uid: string) => db.collection("alTaghiaHostRooms").doc(uid);
const guestRef = (uid: string) => db.collection("alTaghiaGuestIdentities").doc(uid);
const roomValue = (value: FirebaseFirestore.DocumentData | undefined): Room => {
  check(value, "notFound");
  return value as Room;
};

export const alTaghiaIssueGuestIdentity = onCall(options, async request => {
  const parsed = z.object({ code: codeSchema, device: deviceSchema }).safeParse(request.data);
  if (!parsed.success) throw new HttpsError("invalid-argument", "invalid");
  const board = (await roomRef(parsed.data.code).get()).data() as Game["board"] | undefined;
  if (!board || board.readUntil <= Date.now()) throw new HttpsError("not-found", "الغرفة غير متاحة.");
  const uid = `shg_${hash(`${parsed.data.code}:${parsed.data.device}`)}`;
  return { uid, token: await getAuth().createCustomToken(uid) };
});

function authenticated<T extends z.ZodTypeAny, R>(schema: T, run: (uid: string, data: z.output<T>, request: CallableRequest) => Promise<R>) {
  return onCall(options, async request => {
    if (!request.auth) throw new HttpsError("unauthenticated", "auth", { reason: "auth" });
    const parsed = schema.safeParse(request.data);
    if (!parsed.success) throw new HttpsError("invalid-argument", "invalid", { reason: "invalid" });
    try { return await run(request.auth.uid, parsed.data, request); }
    catch (error) {
      if (error instanceof GameError) {
        const statuses = { forbidden: "permission-denied", device: "permission-denied",
          notFound: "not-found", stale: "aborted", busy: "resource-exhausted", sessionInvalid: "unauthenticated",
          guestOnly: "permission-denied" } as const;
        const status = statuses[error.key as keyof typeof statuses] ?? "failed-precondition";
        throw new HttpsError(status, error.key, { reason: error.key });
      }
      throw error;
    }
  });
}

const hashMatches = (m: Member, c: Cred) => check(m.deviceHash === hash(c.device), "device");
function live(r: Room, now: number) {
  check(!r.deleteAt && now < r.expiresAt, "closed");
}
function expiry(r: Room) {
  r.expiresAt = Math.min(r.activityAt + timing.idle, r.hostAt + timing.host);
  r.game.board.readUntil = r.activityAt + timing.idle;
}
function writeGame(tx: Transaction, r: Room, previous?: Room) {
  const { code } = r.game.board;
  if (!previous) { tx.set(stateRef(code), r); tx.set(roomRef(code), r.game.board); return; }
  const changes:Record<string,unknown>={}, boardChanges:Record<string,unknown>={};
  const diff=(before:object,after:object,prefix:string,target:Record<string,unknown>)=>{
    const old=before as Record<string,unknown>, next=after as Record<string,unknown>;
    for(const key of new Set([...Object.keys(old),...Object.keys(next)]))
      if(JSON.stringify(old[key])!==JSON.stringify(next[key]))target[prefix+key]=Object.hasOwn(next,key)?next[key]:FieldValue.delete();
  };
  diff(previous.game.board,r.game.board,"",boardChanges);
  for(const [key,value] of Object.entries(boardChanges))changes["game.board."+key]=value;
  const {board:oldBoard,...oldGame}=previous.game,{board:newBoard,...newGame}=r.game;
  diff(oldGame,newGame,"game.",changes);
  const {game:oldEngine,...oldRoom}=previous,{game:newEngine,...newRoom}=r;
  diff(oldRoom,newRoom,"",changes);
  if(Object.keys(changes).length)tx.update(stateRef(code),changes);
  if(Object.keys(boardChanges).length)tx.update(roomRef(code),boardChanges);
}
function writeMember(tx: Transaction, code: string, uid: string, m: Member, publishPresence = true) {
  tx.set(memberRef(code, uid), m);
  if (publishPresence && m.seat) tx.set(presenceRef(code, m.seat), { until: m.until });
  if (publishPresence && m.mode === "host") tx.set(presenceRef(code, "host"), { until: m.until });
}
function session(r: Room, m: Member) {
  return { code: r.game.board.code, seat: m.seat, mode: m.mode, nextSequence: m.sequence + 1, lastOperation:m.lastOperation??null, board: r.game.board };
}
function newMember(device: string, tab: string, seat: string | null, mode: Member["mode"], now: number): Member {
  return { deviceHash: hash(device), tab, seat, mode, until: now + timing.presence, lastOperation: null, sequence: 0 };
}
function validMember(value: FirebaseFirestore.DocumentData | undefined, c: Cred, now: number) {
  check(value, "forbidden");
  const member = value as Member;
  hashMatches(member, c);
  check(member.tab === c.tab && member.until > now, "busy");
  return member;
}
async function releaseHostIfCurrent(tx: Transaction, r: Room) {
  const ref = hostRef(r.hostUid);
  const current = await tx.get(ref);
  return () => { if (current.data()?.code === r.game.board.code) tx.delete(ref); };
}
function seal(r: Room, reason: NonNullable<Game["board"]["closedReason"]>, now: number) {
  if (r.game.board.phase !== "closed") {
    close(r.game, reason);
    r.game.board.version++;
  }
  r.deleteAt = now + timing.retention;
  r.game.board.readUntil = r.deleteAt;
  r.expiresAt = r.deleteAt;
  r.screenHash = "";
  delete r.hostPhoneHash;
}

export const alTaghiaCreateRoom = authenticated(z.object({ name, playing: z.boolean(), mode: z.enum(["shared", "phones"]).optional(), device: deviceSchema, tab: uuid, sessionSecret: deviceSchema, operationId: uuid }), async (uid, data, request) => {
  check(request.auth?.token.firebase?.sign_in_provider !== "anonymous", "sessionInvalid");
  await catalogue.getPlayableGame(uid, data.sessionSecret, { gameId: "al-taghia" });
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]!).join("");
    const result = await db.runTransaction(async tx => {
      const now = Date.now();
      const [index] = await Promise.all([tx.get(hostRef(uid)),validatePlayerSessionInTransaction(tx, uid, data.sessionSecret)]);
      const oldCode = index.data()?.code as string | undefined;
      if (oldCode) {

        const r = roomValue((await tx.get(stateRef(oldCode))).data());
        const existing = (await tx.get(memberRef(oldCode, uid))).data() as Member;
        if (!r.deleteAt && now < r.expiresAt) {
          hashMatches(existing, { ...data, code: oldCode });
          check(existing.until <= now || existing.tab === data.tab, "busy");
          existing.tab = data.tab;
          existing.until = now + timing.presence;
          r.hostAt = now;
          expiry(r);
          tx.set(stateRef(oldCode), r);
          writeMember(tx, oldCode, uid, existing);
          return session(r, existing);
        }
      }
      if ((await tx.get(roomRef(code))).exists) return null;
      const seat = data.playing ? randomUUID() : null;
      const game = newGame(code, data.name, seat, [], now + timing.idle);
      if (seat) addSeat(game, seat, data.name);
      if (data.mode) game.board.mode = data.mode;
      game.board.hostPhonePending = data.mode === "shared" && Boolean(seat);
      const hostMemberSeat = game.board.hostPhonePending ? null : seat;

      const r: Room = {
        game, hostUid: uid, screenUid: null, screenHash: "",
        hostAt: now, activityAt: now, expiresAt: now + timing.host,
        deleteAt: null, seatUids: hostMemberSeat ? { [hostMemberSeat]: uid } : {}
      };
      const m = newMember(data.device, data.tab, hostMemberSeat, "host", now);
      tx.set(hostRef(uid), { code });
      writeGame(tx, r);
      writeMember(tx, code, uid, m);
      return session(r, m);
    });
    if (result) return result;
  }
  throw new GameError("busy");
});

export const alTaghiaEnterRoom = authenticated(credentials.extend({
  name: name.optional(), screenKey: deviceSchema.optional(), hostPhoneKey: deviceSchema.optional(), guest: z.boolean().optional()
}), (uid, data) => db.runTransaction(async tx => {
  const now = Date.now();
  const [state,access] = await tx.getAll(stateRef(data.code),memberRef(data.code,uid));
  const r = roomValue(state.data());
  const existing = access.data() as Member | undefined;
  if (existing) {
    if (existing.mode === "host") await validatePlayerSessionInTransaction(tx, uid, data.sessionSecret);
    if (data.guest) check(existing.mode === "player", "guestOnly");
    if (data.hostPhoneKey) check(existing.mode === "player" && existing.seat === r.game.board.hostSeat, "forbidden");
    hashMatches(existing, data);
    check(existing.until <= now || existing.tab === data.tab, "busy");
    check(r.deleteAt ? now < r.deleteAt : now < r.expiresAt, "closed");
    existing.tab = data.tab;
    existing.until = now + timing.presence;
    if (existing.mode === "host" && !r.deleteAt) {
      r.hostAt = now;
      expiry(r);
      tx.set(stateRef(data.code), r);
    }
    if (existing.mode === "player") tx.set(guestRef(uid), { guest: true });
    writeMember(tx, data.code, uid, existing);
    return session(r, existing);
  }
  live(r, now);
  if (data.hostPhoneKey || !data.screenKey) check(!(await tx.get(hostRef(uid))).exists, "forbidden");
  let member: Member;
  if (data.hostPhoneKey) {
    const b = r.game.board;
    check(b.mode === "shared" && b.phase === "lobby" && b.hostSeat && b.hostPhonePending &&
      r.hostPhoneHash === hash(data.hostPhoneKey) && !r.seatUids[b.hostSeat], "forbidden");
    member = newMember(data.device, data.tab, b.hostSeat, "player", now);
    r.seatUids[b.hostSeat] = uid;
    delete r.hostPhoneHash;
    b.hostPhonePending = false;
    b.version++;
    r.activityAt = now;
    expiry(r);
    writeGame(tx, r);
  } else if (data.screenKey) {
    check(!data.guest && !r.game.board.mode, "forbidden");
    check(r.screenHash && hash(data.screenKey) === r.screenHash && !r.screenUid, "forbidden");
    r.screenUid = uid;
    r.screenHash = "";
    member = newMember(data.device, data.tab, null, "screen", now);
    tx.set(stateRef(data.code), r);
  } else {
    check(data.name, "sessionInvalid");
    const seat = randomUUID();
    addSeat(r.game, seat, data.name);
    r.seatUids[seat] = uid;
    member = newMember(data.device, data.tab, seat, "player", now);
    r.activityAt = now;
    expiry(r);
    writeGame(tx, r);
  }
  if (member.mode === "player") tx.set(guestRef(uid), { guest: true });
  writeMember(tx, data.code, uid, member);
  return session(r, member);
}));

export const alTaghiaHostPhonePass = authenticated(credentials, (uid, data) => db.runTransaction(async tx => {
  const now = Date.now();
  const r = roomValue((await tx.get(stateRef(data.code))).data());
  const member = validMember((await tx.get(memberRef(data.code, uid))).data(), data, now);
  await validatePlayerSessionInTransaction(tx, uid, data.sessionSecret);
  live(r, now);
  const b = r.game.board;
  check(member.mode === "host" && b.mode === "shared" && b.phase === "lobby" && b.hostPhonePending, "forbidden");
  const key = randomBytes(32).toString("hex");
  r.hostPhoneHash = hash(key);
  tx.set(stateRef(data.code), r);
  return { key };
}));

export const alTaghiaScreenPass = authenticated(credentials, (uid, data) => db.runTransaction(async tx => {
  const now = Date.now();
  const r = roomValue((await tx.get(stateRef(data.code))).data());
  const member = validMember((await tx.get(memberRef(data.code, uid))).data(), data, now);
  await validatePlayerSessionInTransaction(tx, uid, data.sessionSecret);
  live(r, now);
  check(member.mode === "host" && !r.game.board.mode, "forbidden");
  const key = randomBytes(32).toString("hex");
  if (r.screenUid) tx.delete(memberRef(data.code, r.screenUid));
  r.screenUid = null;
  r.screenHash = hash(key);
  tx.set(stateRef(data.code), r);
  return { key };
}));

export const alTaghiaPreviewPass = authenticated(credentials, (uid, data) => db.runTransaction(async tx => {
  const now = Date.now();
  const r = roomValue((await tx.get(stateRef(data.code))).data());
  const member = validMember((await tx.get(memberRef(data.code, uid))).data(), data, now);
  await validatePlayerSessionInTransaction(tx, uid, data.sessionSecret);
  live(r, now);
  check(member.mode === "host", "forbidden");
  const key = randomBytes(32).toString("hex");
  tx.set(previewRef(data.code), { keyHash: hash(key), expiresAt: now + 60 * 60_000 });
  return { key };
}));

export const alTaghiaReadPreview = authenticated(z.object({ code: codeSchema, key: deviceSchema }), async (_uid, data) => {
  const [grant, room] = await db.getAll(previewRef(data.code), roomRef(data.code));
  const pass = grant?.data();
  const now = Date.now();
  check(pass && now < pass.expiresAt && hash(data.key) === pass.keyHash, "previewExpired");
  const board = room?.data() as Game["board"] | undefined;
  check(board && now < board.readUntil, "previewExpired");
  const snapshots = await roomRef(data.code).collection("presence").get();
  const online = snapshots.docs.filter(s => s.get("until") > now).map(s => s.id);
  return { board: { ...board, revealed: ["finished", "cancelled", "closed"].includes(board.phase) ? board.revealed : [], eligible: [], targets: [] }, online };
});

export const alTaghiaHeartbeat = authenticated(credentials, (uid, data) => db.runTransaction(async tx => {
  const now = Date.now();
  const [state, access] = await tx.getAll(stateRef(data.code), memberRef(data.code, uid));
  const r = roomValue(state.data());
  const found = access.data();
  check(found, "forbidden");
  const m = found as Member;
  if (m.mode === "host") await validatePlayerSessionInTransaction(tx, uid, data.sessionSecret);
  hashMatches(m, data);
  check(m.until <= now || m.tab === data.tab, "busy");
  if (r.deleteAt) {
    check(now < r.deleteAt, "closed");
    return { closed: true };
  }
  live(r, now);
  if (m.until - now > timing.presence - 10_000 && m.tab === data.tab) return { closed: false };
  m.tab = data.tab;
  m.until = now + timing.presence;
  if (m.mode === "host") {
    r.hostAt = now;
    expiry(r);
    tx.update(stateRef(data.code), { hostAt: r.hostAt, expiresAt: r.expiresAt });
  }
  writeMember(tx, data.code, uid, m);
  return { closed: false };
}));

export const alTaghiaReadRoom = authenticated(credentials, async (uid, data) => {
  const [room, access] = await db.getAll(stateRef(data.code), memberRef(data.code, uid));
  const now = Date.now();
  const r = roomValue(room?.data());
  if (!access?.exists) throw new GameError("sessionInvalid");
  validMember(access.data(), data, now);
  if ((access.data() as Member).mode === "host") await db.runTransaction(tx => validatePlayerSessionInTransaction(tx, uid, data.sessionSecret));
  check(r.deleteAt ? now < r.deleteAt : now < r.expiresAt, "closed");
  const entries = await roomRef(data.code).collection("presence").get();
  return { board: r.game.board, presence: Object.fromEntries(entries.docs.map(item => [item.id, item.get("until")])) };
});

export const alTaghiaReadPersonal = authenticated(credentials.extend({epoch:z.number().int().nonnegative().optional()}), async (uid, data) => {
  const [state, access] = await db.getAll(stateRef(data.code), memberRef(data.code, uid));
  const now = Date.now();
  const r = roomValue(state?.data());
  const member = validMember(access?.data(), data, now);
  if (member.mode === "host") await db.runTransaction(tx => validatePlayerSessionInTransaction(tx, uid, data.sessionSecret));
  live(r, now);
  check(member.mode !== "screen" && !(member.mode === "host" && r.game.board.mode === "shared"), "forbidden");
  if (data.epoch !== undefined) check(data.epoch === r.game.board.epoch, "stale");
  return personal(r.game, member.seat, member.mode === "host");
});

// Only the caller's projection is included, after the same membership/session checks as the decision.
const voteTurn=createRoomTurn();

function decisionReceipt(r: Room, m: Member, now: number) {
  const readable = r.deleteAt ? now < r.deleteAt : now < r.expiresAt;
  return { version:r.game.board.version, sequence:m.sequence,
    ...(readable && !r.deleteAt && m.seat && !(m.mode === "host" && r.game.board.mode === "shared")
      ? {personal:personal(r.game,m.seat,m.mode === "host")} : {}) };
}

export const alTaghiaAct = authenticated(credentials.extend({
  epoch: z.number().int().nonnegative(), version: z.number().int().nonnegative(), id: uuid,
  sequence: z.number().int().positive(), decision
}), async (uid, data) => {
  if (data.decision.kind === "deal") await enforceRequestLimit(uid, data.sessionSecret, "session-create", 12);
  const operationStarted = Date.now();
  let attempts = 0;
  const commit = () => db.runTransaction(async tx => {
  attempts++;
  const now = Date.now();
  const ref = memberRef(data.code, uid);
  const [state,access] = await tx.getAll(stateRef(data.code),ref);
  const r = roomValue(state.data());
  const previousState = structuredClone(r);
  const m = validMember(access.data(), data, now);
  if (m.mode === "host") await validatePlayerSessionInTransaction(tx, uid, data.sessionSecret);
  check(m.mode !== "screen", "forbidden");
  const b = r.game.board;
  if (m.lastOperation === data.id && m.sequence === data.sequence) {
    if (r.platformSessionId && ["finished", "cancelled", "closed"].includes(b.phase)) {
      const finish = await prepareEngineSessionFinish(tx, r.platformSessionId, r.hostUid, "al-taghia");
      finish(b.phase === "finished", now);
    }
    return decisionReceipt(r, m, now);
  }
  live(r, now);
  check(data.sequence === m.sequence + 1 && b.epoch === data.epoch, "stale");
  const d: Decision = data.decision;
  check(data.version === b.version ||
    (data.version < b.version && (d.kind === "vote" || d.kind === "ready")), "stale");
  decide(r.game, { seat: m.seat, host: m.mode === "host" }, d);
  if (d.kind === "deal") {
    check(m.mode === "host", "forbidden");
    const started = await createGameSessionInTransaction(tx, uid, data.sessionSecret, { gameId: "al-taghia", operationId: data.id }, "direct");
    check(started.status === "active", "stale");
    r.platformSessionId = started.sessionId;
    r.platformMatchNumber = r.game.board.match;
  }
  const releaseHost = d.kind === "close" ? await releaseHostIfCurrent(tx, r) : undefined;
  if (r.platformSessionId && (["finished", "cancelled", "closed"].includes(r.game.board.phase) || ["finished", "cancelled", "closed"].includes(previousState.game.board.phase))) {
    const finish = await prepareEngineSessionFinish(tx, r.platformSessionId, r.hostUid, "al-taghia");
    finish(r.game.board.phase === "finished" || previousState.game.board.phase === "finished", now);
  }
  if (d.kind === "remove") {
    const removed = r.seatUids[d.target];
    check(removed, "target");
    delete r.seatUids[d.target];
    tx.delete(memberRef(data.code, removed));
    tx.delete(presenceRef(data.code, d.target));
  }
  if (d.kind === "close") {
    releaseHost?.();
    seal(r, "host", now);
  } else {
    r.activityAt = now;
    if (m.mode === "host") r.hostAt = now;
    expiry(r);
  }
  m.lastOperation = data.id;
  m.sequence = data.sequence;
  const renewPresence = m.until - now <= timing.presence - 10_000;
  if (renewPresence) m.until = now + timing.presence;
  writeMember(tx, data.code, uid, m, renewPresence);
  writeGame(tx, r, previousState);
  return decisionReceipt(r, m, now);
  }, { maxAttempts: 12 });
  const result = await (data.decision.kind === "vote" ? voteTurn(data.code,commit) : commit());
  const durationMs = Date.now() - operationStarted;
  if (attempts > 1 || durationMs > 1500) logger.info("alTaghia.transaction", {attempts,durationMs,kind:data.decision.kind});
  return result;
});

export async function sweepRooms(now = Date.now()) {
  const due = await db.collectionGroup("alTaghiaServer").where("expiresAt", "<=", now).orderBy("expiresAt").limit(250).get();
  const outcomes = await Promise.allSettled(due.docs.map(async doc => {
    const purge = await db.runTransaction(async tx => {
      const snapshot = await tx.get(doc.ref);
      if (!snapshot.exists) return false;
      const r = roomValue(snapshot.data());
      if (r.deleteAt) {
        if (r.platformSessionId) { const finish = await prepareEngineSessionFinish(tx, r.platformSessionId, r.hostUid, "al-taghia"); finish(r.game.board.winner !== null, now); }
        return r.deleteAt <= now;
      }
      if (r.expiresAt > now) return false;
      const releaseHost = await releaseHostIfCurrent(tx, r);
      const finish = r.platformSessionId ? await prepareEngineSessionFinish(tx, r.platformSessionId, r.hostUid, "al-taghia") : undefined;
      finish?.(r.game.board.phase === "finished", now);
      releaseHost();
      seal(r, r.activityAt + timing.idle <= r.hostAt + timing.host ? "idle" : "absent", now);
      writeGame(tx, r);
      return false;
    });
    if (purge) await deleteClosedRoom(doc.ref);
  }));
  const failures = outcomes.filter(o => o.status === "rejected");
  if (failures.length) logger.error("Room cleanup failed; the next sweep retries", failures);
}

// The state document is the retry marker and is removed only after its siblings.
async function deleteClosedRoom(state: DocumentReference) {
  const root = state.parent.parent!;
  const groups = await root.listCollections();
  for (const group of groups) {
    if (group.id !== state.parent.id) await db.recursiveDelete(group);
  }
  const batch = db.batch();
  batch.delete(root);
  batch.delete(state);
  await batch.commit();
}
export const alTaghiaPurgeRooms = onSchedule({ region, schedule: "every 5 minutes", maxInstances: 1, concurrency: 1 }, async () => {
  await sweepRooms();
});

