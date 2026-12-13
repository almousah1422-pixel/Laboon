import {environment} from '../../../core/firebase';
import {copyDiagnostics,diagnostic,installDiagnostics,safeError} from '../../../core/diagnostics';
import {newerPersonal,personalMatches,receiptCoversBoard} from '../../../core/transport/personal-state.mjs';
import {startRoomLease} from '../../../core/transport/room-lease.mjs';
import {watchPageWake} from '../../../core/transport/page-wake.mjs';
import {startRoomSync} from '../../../core/transport/room-sync.mjs';
import {sessionVerified,watchSessionVerification} from '../../../core/transport/session-verification.mjs';
import {GameErrorBoundary} from './ErrorBoundary';
installDiagnostics('al-taghia');
import {observePerformance,recordMetric} from '../../../core/performance';
observePerformance();
import { useEffect, useRef, useState } from "react";

import { createRoot } from "react-dom/client";
import { timing } from "../functions/src/protocol.ts";
import type { Board, Decision, Personal, RoomMode } from "../functions/src/protocol.ts";
import { api, connect, restartRoomNetwork, disposeGameServices, credentials, db, firestoreApi, lockRoom, operationId, previewRoute, rememberRoom, roomKey, url } from "./firebase";
import type { Session } from "./firebase";
import { Dialog, JoinCode, Roster, Rules, Summary, Table, PublicEvents } from "./ui";
import { Host, Player } from "./play";
import { SharedRoom } from "./shared";
import { Preview, PreviewLinkPage } from "./preview";
import { AppError, errorReason, message, phaseAr } from "./strings";
import "./style.css";
import "./boards.css";
import "./shared.css";

const roomValid = (code: string) => /^[A-HJ-NP-Z2-9]{6}$/.test(code);
const terminal = (b: Board) => ["finished", "cancelled", "closed"].includes(b.phase);
const urlRoom = (url.searchParams.get("room") ?? "").toUpperCase();
const display = url.searchParams.has("screen");
const fragment = new URLSearchParams(url.hash.slice(1));
const pass = fragment.get("key");
const hostPhonePass = fragment.get("seat");
const invitation = url.searchParams.has("room");


function useAudio() {
  const [muted, setMuted] = useState(() => {
    try { return localStorage.getItem("table-sound") === "off"; } catch { return false; }
  });
  const context = useRef<AudioContext | null>(null);
  useEffect(() => {
    const arm = () => {
      try { context.current ??= new AudioContext(); void context.current.resume().catch(() => {}); } catch { /* browser support */ }
    };
    window.addEventListener("pointerdown", arm);
    window.addEventListener("keydown", arm);
    return () => { window.removeEventListener("pointerdown", arm); window.removeEventListener("keydown", arm); };
  }, []);
  const toggle = () => {
    try { localStorage.setItem("table-sound", muted ? "on" : "off"); } catch { /* preference is optional */ }
    setMuted(!muted);
  };
  function play(notes: number[]) {
    const ctx = context.current;
    if (muted || ctx?.state !== "running") return;
    notes.forEach((hz, i) => {
      const start = ctx.currentTime + i * .14;
      const tone = ctx.createOscillator(), gain = ctx.createGain();
      tone.type = "triangle"; tone.frequency.value = hz;
      gain.gain.setValueAtTime(.001, start); gain.gain.exponentialRampToValueAtTime(.095, start + .024);
      gain.gain.exponentialRampToValueAtTime(.001, start + .23);
      tone.connect(gain).connect(ctx.destination); tone.start(start); tone.stop(start + .25);
    });
  }
  return { muted, toggle, play };
}

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [board, setBoard] = useState<Board | null>(null);
  const [personal, setPersonal] = useState<Personal | null>(null);
  const [decisionRevision,setDecisionRevision] = useState(0);
  const sessionGeneration = useRef(0);
  const receipt = useRef<{value:Personal;lease:number;watch:number;online:boolean;receivedAt:number}|null>(null);
  const [presence, setPresence] = useState<Record<string, number>>({});
  const [now, setNow] = useState(Date.now());
  const [online, setOnline] = useState(navigator.onLine);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [playing, setPlaying] = useState(true);
  const [mode, setMode] = useState<RoomMode>("shared");
  const [tab, setTab] = useState<"host" | "player" | "screen">("player");
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");
  const [copyStatus,setCopyStatus] = useState("");
  const [entryRetry, setEntryRetry] = useState<(() => void) | null>(null);
  const [roomIssue, setRoomIssue] = useState("");
  const [leaseIssue, setLeaseIssue] = useState("");
  const [personalIssue, setPersonalIssue] = useState("");
  const [leaseRevision,setLeaseRevision] = useState(0);
  const [leaseVerified,setLeaseVerified] = useState(false);
  const [recovering,setRecovering] = useState(false);
  const lastLeaseAt=useRef(0);
  const leaseRecovery=useRef<ReturnType<typeof startRoomLease<Session>>|null>(null);
  const watchAttempt = 0;
  const [platformVerified,setPlatformVerified]=useState(sessionVerified);
  // Guest/screen membership is verified separately; only the host uses the platform session.
  const accountVerified=session?.mode!=='host'||platformVerified;
  useEffect(()=>watchSessionVerification(setPlatformVerified),[]);
  const retryWatch=()=>{diagnostic('retry-click',{operation:'watchRoom'});leaseRecovery.current?.wake(true);};
  const [guide, setGuide] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [previewLink, setPreviewLink] = useState("");

  const [screenLink, setScreenLink] = useState("");
  const [confirm, setConfirm] = useState<{ label: string; decision: Decision; epoch: number; version: number } | null>(null);
  const release = useRef<(() => void) | null>(null);
  const previous = useRef<Board | null>(null);
  const sequence = useRef(1);
  const pending = useRef<Parameters<typeof api.act>[0] | null>(null);
  const flight = useRef(false);
  const decisionFlight = useRef(false);
  const audio = useAudio();
  const combinedHost = session?.mode === "host" && board?.mode === "phones" && Boolean(session.seat);

  async function enter(make: boolean, room: string, joinName?: string, screenKey?: string, hostPhoneKey?: string) {
    if (flight.current || (make && (invitation || session?.mode === "player"))) return;
    setError(""); setEntryRetry(null); setBusy(true); flight.current = true;
    let unlock: (() => void) | null = null;
    try {
      if (!make && !roomValid(room)) throw new AppError("invalid");
      const uid = await connect();
      if (!make) {
        unlock = await lockRoom(uid, room);
      }
      const c = credentials(room);
      const s = make ? await api.create({ name, playing, mode, device: c.device, tab: c.tab }) :
        await api.enter({ ...c, ...(invitation && !display ? { guest: true } : {}), ...(joinName === undefined ? {} : { name: joinName }),
          ...(screenKey === undefined ? {} : { screenKey }),
          ...(hostPhoneKey === undefined ? {} : { hostPhoneKey }) });
      unlock ??= await lockRoom(uid, s.code);
      try { rememberRoom(s.code, s.mode); }
      catch { throw new AppError("storage-unavailable"); }
      release.current = unlock;
      if (s.mode === "player" && !invitation) {
        const roomUrl = new URL(url);
        roomUrl.searchParams.set("room", s.code);
        roomUrl.hash = "";
        history.replaceState(null, "", roomUrl);
      } else if (screenKey || hostPhoneKey) history.replaceState(null, "", url.pathname + url.search);
      setBoard(s.board ?? null);
      setSyncing(true);
      sessionGeneration.current++; receipt.current=null;
      setPersonal(null);
      lastLeaseAt.current=Date.now();setLeaseVerified(true);
      setSession(s);
      sequence.current = s.nextSequence;
      setTab(s.mode === "player" ? "player" : s.mode);
    } catch (e) {
      unlock?.();
      setError(message(e, make ? "createRoom" : "enterRoom"));
      if (["unavailable", "deadline-exceeded", "busy", "auth", "sessionInvalid", "storage-unavailable", "unknown"].includes(errorReason(e))) {
        setEntryRetry(() => () => void enter(make, room, joinName, screenKey, hostPhoneKey));
      }
    } finally { setBusy(false); flight.current = false; }
  }

  useEffect(() => {
    try {
      const saved = localStorage.getItem(roomKey);
      if (display || hostPhonePass || (saved && (!invitation || saved === urlRoom))) {
        void enter(false, display || hostPhonePass ? urlRoom : saved!, undefined, pass ?? undefined, hostPhonePass ?? undefined);
      }
    } catch {
      setError(message(new AppError("storage-unavailable"), "restoreRoom"));
    }
    const tick = window.setInterval(() => setNow(Date.now()), 2000);
    const sync = () => setOnline(navigator.onLine);
    window.addEventListener("online", sync); window.addEventListener("offline", sync);
    return () => {
      window.clearInterval(tick); window.removeEventListener("online", sync); window.removeEventListener("offline", sync);
    };
  }, []);

  function leave() {
    sessionGeneration.current++; receipt.current=null;lastLeaseAt.current=0;setLeaseVerified(false);
    release.current?.(); release.current = null;
    try { localStorage.removeItem(roomKey); } catch { /* storage can be blocked */ }
    pending.current = null; previous.current = null;
    setRoomIssue(""); setLeaseIssue(""); setPersonalIssue(""); setEntryRetry(null);
    setSession(null); setBoard(null); setPersonal(null); setPresence({}); setConfirm(null); setScreenLink(""); setPreviewing(false); setPreviewLink(""); setSyncing(false);
    if (display) location.assign("/play/al-taghia");
  }

  useEffect(() => {
    if(!session)return;
    if(!online||!leaseVerified){setSyncing(true);if(!online)setRoomIssue(message(new AppError('unavailable'),'watchRoom'));return;}
    const started=performance.now();let first=true;
    const at=firestoreApi.doc(db,'alTaghiaRooms',session.code);
    return startRoomSync<Board>({
      subscribeBoard:(next,fail)=>firestoreApi.onSnapshot(at,{includeMetadataChanges:true},snap=>next({fromCache:snap.metadata.fromCache,exists:snap.exists(),board:snap.data() as Board}),fail),
      subscribePresence:(next,fail)=>firestoreApi.onSnapshot(firestoreApi.collection(at,'presence'),{includeMetadataChanges:true},snap=>next({fromCache:snap.metadata.fromCache,presence:Object.fromEntries(snap.docs.map(entry=>[entry.id,entry.get('until') as number]))}),fail),
      readRoom:()=>api.room(credentials(session.code)),
      retryable:error=>['roomTimeout','unavailable','deadline-exceeded','unknown'].includes(errorReason(error)),
      onBoard:setBoard,onPresence:setPresence,onSyncing:setSyncing,
      onIssue:error=>setRoomIssue(error?message(error,'watchRoom'):''),
      event:(name,fields)=>{
        diagnostic(name,{operation:'watchRoom',...(fields?.error?{...safeError(fields.error),reason:errorReason(fields.error)}:{})});
        if(name==='listener-live'&&first){first=false;recordMetric('game.authoritativeSnapshot',performance.now()-started);}
      }
    });
  },[session,online,watchAttempt,leaseRevision,leaseVerified]);

  useEffect(() => {
    if(!session)return;
    if(!online){lastLeaseAt.current=0;setLeaseVerified(false);setSyncing(true);return;}
    const generation=sessionGeneration.current;
    const controller=startRoomLease({heartbeat:()=>api.heartbeat(credentials(session.code)),restore:async()=>{const value=await api.enter(credentials(session.code));await restartRoomNetwork();return value;},
      retryable:e=>['unavailable','deadline-exceeded','unknown'].includes(errorReason(e)),
      onVerified:value=>{setLeaseVerified(value);if(value)lastLeaseAt.current=Date.now();else{receipt.current=null;setSyncing(true);}},
      onRecovering:setRecovering,onIssue:e=>setLeaseIssue(e?message(e,'heartbeat'):''),
      onRestored:value=>{
        if(generation!==sessionGeneration.current)return;
        if(value.code!==session.code||value.seat!==session.seat||value.mode!==session.mode)throw new AppError('sessionInvalid');
        sequence.current=Math.max(sequence.current,value.nextSequence);
        if(pending.current&&value.nextSequence>pending.current.sequence){if(value.lastOperation===pending.current.id)setError("");pending.current=null;}
        setBoard(previous=>!previous||value.board.version>=previous.version?value.board:previous);
        receipt.current=null;setLeaseRevision(n=>n+1);
      },
      event:(name,fields)=>diagnostic(name,{operation:'heartbeat',...(fields?.error?{...safeError(fields.error),reason:errorReason(fields.error)}:{})}),heartbeatMs:timing.heartbeat
    });
    leaseRecovery.current=controller;
    const stopWake=watchPageWake({wake:()=>controller.wake()});
    if(!lastLeaseAt.current||Date.now()-lastLeaseAt.current>timing.heartbeat)controller.wake();
    return()=>{stopWake();controller.stop();if(leaseRecovery.current===controller)leaseRecovery.current=null;};
  },[session,online]);

  useEffect(()=>{if(accountVerified&&session)leaseRecovery.current?.wake();},[accountVerified]);

  useEffect(()=>{receipt.current=null;},[session,leaseRevision,watchAttempt,online,tab,previewing]);

  useEffect(() => {
    setPersonalIssue("");
    if (!session?.seat || !board || (session.mode === "host" && board.mode === "shared") || previewing || !online || !leaseVerified || syncing || (!combinedHost && tab !== "player") || board.paused || board.phase === "lobby" || terminal(board)) return;
    // A receipt can replace the extra private call, but a lost/delayed response must not block reads.
    if (receipt.current && receipt.current.lease === leaseRevision && receipt.current.watch === watchAttempt && receipt.current.online === online && performance.now()-receipt.current.receivedAt <= 2000 && receiptCoversBoard(receipt.current.value,board)) return;
    let active = true, inFlight = false, failures = 0;
    let retry: number | undefined;
    const fetch = async () => {
      if (!active || inFlight) return;
      inFlight = true;
      window.clearTimeout(retry);
      try {
        const value = await api.personal({...credentials(session.code), epoch:board.epoch});
        if (active) { setPersonal(previous=>newerPersonal(previous,value)); setPersonalIssue(""); failures = 0; }
      } catch (e) {
        if (active) {
          setPersonalIssue(message(e, "readPersonal"));
          if (["unavailable", "deadline-exceeded", "unknown"].includes(errorReason(e)))
            retry = window.setTimeout(fetch, Math.min(20_000, 2000 * 2 ** Math.min(failures++, 4)));
        }
      } finally { inFlight = false; }
    };
    const deferred = decisionFlight.current ? window.setTimeout(fetch,250) : undefined;
    if(deferred===undefined)void fetch();
    return () => { active = false; window.clearTimeout(retry); window.clearTimeout(deferred); };
  }, [session, board?.epoch, board?.paused, leaseRevision, combinedHost, online, syncing, tab, previewing, watchAttempt, decisionRevision, leaseVerified]);

  useEffect(() => {
    if (!board) return;
    const last = previous.current;
    previous.current = board;
    if (!last) return;
    if (board.winner && last.winner !== board.winner) audio.play([330, 440, 554, 660]);
    else if (last.executives.length < board.executives.length) audio.play(board.executives.at(-1)?.power === "execute" ? [145, 88] : [245, 333]);
    else if (last.laws.length < board.laws.length) audio.play([392, 523]);
    else if (last.approved === null && board.approved !== null) audio.play(board.approved ? [349, 466, 587] : [415, 311, 233]);
    else if ((last.phase === "roles" || last.phase === "lobby") && last.phase !== board.phase) audio.play([277, 370, 440]);
    else if (last.seats.length < board.seats.length) audio.play([440]);
  }, [board]);

  async function submit(d: Decision, epoch: number, version: number) {
    if (!session || flight.current || !accountVerified || !online || syncing || !leaseVerified || Boolean(leaseIssue)) return;
    if(Date.now()-lastLeaseAt.current>=timing.presence){leaseRecovery.current?.wake();return;}
    setError(""); setBusy(true); flight.current = true; decisionFlight.current=true;
    const old = pending.current;
    const same = old?.epoch === epoch && JSON.stringify(old.decision) === JSON.stringify(d);
    const request = same ? old : {
      ...credentials(session.code), decision: d, epoch, version, id: operationId(), sequence: sequence.current
    };
    pending.current = request;
    try {
      const generation=sessionGeneration.current;
      const result = await api.act(request);
      if(generation!==sessionGeneration.current)return;
      sequence.current = Math.max(sequence.current, result.sequence + 1);
      if(result.personal){
        receipt.current={value:result.personal,lease:leaseRevision,watch:watchAttempt,online,receivedAt:performance.now()};
        setPersonal(previous=>newerPersonal(previous,result.personal!));
      } else if (d.kind === "vote") setPersonal(p => p?.epoch === epoch ? { ...p, vote: d.yes,version:result.version } : p);
      pending.current = null;
    } catch (e) {
      setError(message(e, d.kind === "vote" ? "vote" : "act"));
      const key = errorReason(e);
      if (["stale", "paused", "phase", "already", "target", "forbidden", "notReady"].includes(key)) pending.current = null;
      // Reconcile a lost response against the server without submitting a second decision.
      try {
        const restored = await api.enter(credentials(session.code));
        if (restored.nextSequence > request.sequence) {pending.current = null;if(restored.lastOperation===request.id){setError("");if(d.kind === "vote")setPersonal(p=>p?.epoch===epoch?{...p,vote:d.yes,version:restored.board.version}:p);}}
        sequence.current = Math.max(sequence.current,restored.nextSequence);
      } catch { /* the same operation can safely be retried after reconnecting */ }
    } finally { flight.current = false; decisionFlight.current=false; setBusy(false); setDecisionRevision(n=>n+1); }
  }
  const send = (decision: Decision, label?: string) => {
    if (!board) return;
    if (label) setConfirm({ label, decision, epoch: board.epoch, version: board.version });
    else void submit(decision, board.epoch, board.version);
  };
  async function pair() {
    if (!session || flight.current) return;
    setBusy(true); flight.current = true;
    try {
      const phone = board?.mode === "shared";
      const getPass = phone ? api.hostPhonePass : api.screenPass;
      const { key } = await getPass(credentials(session.code));
      const link = new URL("/play/al-taghia", location.origin);
      link.searchParams.set("room", session.code);
      if (!phone) link.searchParams.set("screen", "1");
      link.hash = (phone ? "seat=" : "key=") + key;
      setScreenLink(link.href);
    } catch (e) { setError(message(e, "displayLink")); }
    finally { setBusy(false); flight.current = false; }
  }

  async function sharePreview() {
    if (!session || session.mode !== "host" || flight.current) return;
    setBusy(true); flight.current = true;
    try {
      const { key } = await api.previewPass(credentials(session.code));
      const link = new URL("/play/al-taghia", location.origin);
      link.searchParams.set("room", session.code);
      link.searchParams.set("preview", "1");
      link.hash = "view=" + key;
      setPreviewLink(link.href);
      setError("");
    } catch (e) { setError(message(e, "displayLink")); }
    finally { setBusy(false); flight.current = false; }
  }

  useEffect(() => {
    if (board?.mode === "shared" && !board.hostPhonePending) setScreenLink("");
  }, [board?.mode, board?.hostPhonePending]);

  const nameField = <label>الاسم<input maxLength={28} required autoComplete="nickname" value={name} onChange={e => setName(e.target.value)} /></label>;
  const connected = new Set(Object.keys(presence).filter(id => presence[id]! > now));
  const livePersonal = (combinedHost || tab === "player") && accountVerified && online && leaseVerified && !syncing && !board?.paused &&
    personalMatches(personal,board) ? personal : null;
  const controls = session && board ? { board, personal: livePersonal, seat: session.seat, busy: busy || !accountVerified || !online || !leaseVerified || syncing || Boolean(leaseIssue), send } : null;
  const host = session?.mode === "host";
  const guest = session?.mode === "player" || (!session && invitation && !display);
  const shared = board?.mode === "shared";
  const isDisplay = tab === "screen" || display || (shared && host);
  const personalOnly = shared && !isDisplay;
  const manages = host && (combinedHost || shared || tab === "host");

  const fixedBoard = shared && host && controls;
  const offline = "انقطع الاتصال. ستُستأنف المزامنة عند عودته.";
  const syncIssue = roomIssue || leaseIssue || personalIssue;
  const syncLabel=recovering||!leaseVerified?"جارٍ استعادة الاتصال بالغرفة…":"جارٍ مزامنة المباراة مع الخادم…";
  const confirmedConnection=online&&leaseVerified&&!syncing&&accountVerified;
  const diagnosticsButton=['local','development'].includes(environment.environment)?<button className="plain" onClick={()=>void copyDiagnostics().then(ok=>setCopyStatus(ok?'نسخت بيانات الفحص':'تعذر النسخ في هذا المتصفح'))}>{copyStatus||'نسخ بيانات الفحص'}</button>:null;
  const errorMessage = syncIssue ? <p className="notice" role="alert">
    {syncIssue} <button className="plain" disabled={!online||recovering} onClick={retryWatch}>إعادة المحاولة</button>{diagnosticsButton}
  </p> : error && <p className="notice" role="alert">{error} {entryRetry ?
    <button className="plain" disabled={busy || !online} onClick={entryRetry}>إعادة المحاولة</button> :
    <button className="plain" onClick={() => setError("")}>إخفاء</button>}{diagnosticsButton}</p>;

  function endPreview() {
    setPreviewing(false);
    setPreviewLink("");
  }

  const previewAction = <button className="outline" onClick={() => setPreviewing(true)}>معاينة الشاشة المشتركة</button>;

  if (previewing && host && board) return <>
    <Preview board={board} online={connected} notice={syncIssue || error || (!online ? offline : board.paused ? "المباراة متوقفة مؤقتًا." : "")}
      actions={<>
        {board.phase !== "closed" && <button className="plain" disabled={busy || !online || syncing}
          onClick={() => void sharePreview()}>رابط العرض</button>}
        <button className="plain" onClick={endPreview}>العودة إلى واجهة المضيف</button>
      </>} />
    {previewLink && <Dialog title="رابط العرض" onClose={() => setPreviewLink("")}>
      <p>يفتح هذا الرابط شاشة للقراءة فقط. يسري لمدة ساعة أو حتى توليد رابط جديد.</p>
      <input readOnly dir="ltr" aria-label="رابط المعاينة" value={previewLink} onFocus={e => e.currentTarget.select()} />
      <div className="choices"><a className="button" href={previewLink} target="_blank" rel="noreferrer">فتح الرابط</a></div>
    </Dialog>}
  </>;

  return <div className={"app" + (isDisplay ? " display" : "") + (fixedBoard ? " board-display" : "")}>
    <header className="mast">
      {guest ? <span className="wordmark"><span aria-hidden="true">✦</span> الطاغية</span> :
        <a className="wordmark" href="/" aria-label="الطاغية، الصفحة الرئيسية"><span aria-hidden="true">✦</span> الطاغية</a>}
      <nav>
        <button className="plain" onClick={() => setGuide(true)}>طريقة اللعب</button>

        <button className="plain sound" aria-pressed={audio.muted} onClick={audio.toggle}>{audio.muted ? "تشغيل الصوت" : "كتم الصوت"}</button>
      </nav>
    </header>
    <main>
      {!session && !display && !hostPhonePass && (invitation ? <section className="paper invitation">
        <h1>الانضمام إلى الغرفة</h1>
        {roomValid(urlRoom) ? <form className="entry" onSubmit={e => {
          e.preventDefault(); void enter(false, urlRoom, name);
        }}>
          {nameField}
          <button type="submit" disabled={busy}>{busy ? "جارٍ الاتصال…" : "انضمام"}</button>
        </form> : <p role="alert">رابط الدعوة غير صالح.</p>}
      </section> : <div className="landing">
        <div className="hero-art" role="img" aria-label="ثلاث شخصيات مرسومة بأسلوب الطباعة الخشبية"><div /><div /><div /></div>
        <div className="hero-content">
          <h1><em>الطاغية</em></h1>
          <p>شكّلوا الحكومة، صوّتوا، واكشفوا الطاغية قبل أن يصل إلى المستشارية.</p>
          {!creating ? <div className="choices"><button onClick={() => setCreating(true)}>إنشاء غرفة</button></div> :
            <form className="entry" onSubmit={e => { e.preventDefault(); void enter(true, ""); }}>
              <h2>إنشاء غرفة</h2>
              {nameField}
              <fieldset><legend>نمط اللعب</legend>
                <label><input type="radio" name="room-mode" checked={mode === "shared"} onChange={() => setMode("shared")} /> اللعب بشاشة مشتركة</label>
                <label><input type="radio" name="room-mode" checked={mode === "phones"} onChange={() => setMode("phones")} /> اللعب بدون شاشة مشتركة</label>
              </fieldset>
              <fieldset><legend>دور المضيف</legend>
                <label><input type="radio" name="host-role" checked={playing} onChange={() => setPlaying(true)} /> مضيف ولاعب</label>
                <label><input type="radio" name="host-role" checked={!playing} onChange={() => setPlaying(false)} /> منظّم فقط</label>
              </fieldset>
              <div className="choices">
                <button disabled={busy} type="submit">{busy ? "جارٍ الاتصال…" : "إنشاء"}</button>
                <button disabled={busy} className="outline" type="button" onClick={() => { setCreating(false); setError(""); }}>رجوع</button>
              </div>
            </form>}
        </div>
      </div>)}
      {!session && hostPhonePass && <section className="paper"><h1>جوال المضيف</h1>
        <p>{busy ? "جارٍ ربط مقعدك…" : "افتح رابط ربط الجوال الصادر من الشاشة المشتركة."}</p>
        {!busy && <button className="outline" onClick={() => void enter(false, urlRoom, undefined, undefined, hostPhonePass)}>إعادة المحاولة</button>}
      </section>}
      {!session && display && <div className="paper"><h1>الشاشة المشتركة</h1><p>{busy ? "جارٍ ربط الشاشة…" : "افتح رابط الربط من لوحة المضيف."}</p></div>}
      {!fixedBoard && !online && <p className="notice" role="status">{offline}</p>}
      {!fixedBoard && errorMessage}
      {((!session && busy) || (session && !board && !syncIssue)) &&
        <p className="notice" role="status">جارٍ تحميل الغرفة…</p>}
      {fixedBoard && <SharedRoom controls={fixedBoard} online={connected} screen={() => void pair()} leave={leave} preview={() => setPreviewing(true)}
        error={errorMessage} notice={!online ? offline : (!confirmedConnection) ? syncLabel :
          board?.paused ? "المباراة متوقفة مؤقتًا." : confirmedConnection && !terminal(fixedBoard.board) && !connected.has("host") ? "المضيف غير متصل." : null} />}
      {session && board && controls && !fixedBoard && <>
        <div className="room-heading">
          <div><span className="edition">الغرفة <b dir="ltr">{board.code}</b>{board.round ? " · الجولة " + board.round : ""}</span>
            <h1>{phaseAr[board.phase]}</h1></div>
          {!combinedHost && !display && !shared && host && (session.seat || !board.mode) && <nav className="tabs" aria-label="واجهات المضيف">
            <button className="outline" aria-pressed={tab === "host"} onClick={() => setTab("host")}>المضيف</button>
            {session.seat && <button className="outline" aria-pressed={tab === "player"} onClick={() => setTab("player")}>اللاعب</button>}
            {!board.mode && <button className="outline" aria-pressed={tab === "screen"} onClick={() => setTab("screen")}>الشاشة المشتركة</button>}
          </nav>}
        </div>
        {(!confirmedConnection) && online && !roomIssue && <p className="notice" role="status">{syncLabel}</p>}
        {board.paused && <p className="notice" role="status">المباراة متوقفة مؤقتًا.</p>}
        {confirmedConnection && !terminal(board) && !connected.has(board.mode ? "host" : board.hostSeat ?? "host") && <p className="notice">المضيف غير متصل.</p>}
        <div className={"room-grid " + (board.phase === "lobby" ? "lobby " : "") + (personalOnly ? "personal-only" : "")}>
          <div className="main-column">
            {manages && <Host {...controls} compact={combinedHost} screen={() => void pair()} actions={previewAction} />}
            {!isDisplay && (combinedHost || tab === "player") && !terminal(board) && <Player {...controls} />}
            {terminal(board) ? <Summary board={board} /> :
              board.phase !== "lobby" && (personalOnly ? <PublicEvents board={board} compact /> :
                board.mode === "phones" ? <details className="public-board" open><summary>حالة المباراة</summary><Table board={board} /></details> : <Table board={board} />)}
            {!guest && board.phase === "closed" && <button className="outline" onClick={leave}>العودة إلى البداية</button>}
          </div>
          {!personalOnly && <div className="side-column">
            {!guest && board.phase === "lobby" && <JoinCode code={board.code} />}
            <Roster board={board} online={connected} remove={manages && board.phase === "lobby" && !controls.busy ?
              id => send({ kind: "remove", target: id }, "إزالة هذا اللاعب من غرفة الانتظار؟") : undefined} />
          </div>}
        </div>
      </>}
    </main>

    {guide && <Dialog title="طريقة اللعب" scrollTitle onClose={() => setGuide(false)}><Rules /></Dialog>}
    {confirm && <Dialog title="تأكيد الإجراء" onClose={() => setConfirm(null)}><p>{confirm.label}</p>
      <div className="choices"><button disabled={busy || !accountVerified || !online || !leaseVerified || syncing || Boolean(leaseIssue) || board?.epoch !== confirm.epoch} onClick={() => {
        setConfirm(null); void submit(confirm.decision, confirm.epoch, confirm.version);
      }}>تأكيد</button><button className="outline" onClick={() => setConfirm(null)}>رجوع</button></div>
    </Dialog>}
    {screenLink && (!shared || board?.hostPhonePending) && <Dialog title={shared ? "ربط جوال المضيف" : "ربط شاشة مشتركة"} onClose={() => setScreenLink("")}>
      {shared && board ? <JoinCode code={board.code} privateLink={screenLink} /> : <>
        <p>افتح الرابط على الكمبيوتر المتصل بالتلفزيون. يُستخدم رابط الربط مرة واحدة.</p>
        <input readOnly dir="ltr" aria-label="رابط ربط الشاشة" value={screenLink} onFocus={e => e.currentTarget.select()} />
        <div className="choices"><a className="button" href={screenLink} target="_blank" rel="noreferrer">فتح الشاشة</a></div>
      </>}
    </Dialog>}
  </div>;
}

const root=createRoot(document.getElementById("root")!);
root.render(<GameErrorBoundary>{previewRoute ? <PreviewLinkPage /> : <App />}</GameErrorBoundary>);
window.addEventListener('laboon:dispose',()=>{root.unmount();void disposeGameServices().catch(()=>{});},{once:true});
