import { useEffect, useRef, useState } from "react";

import { createRoot } from "react-dom/client";
import { timing } from "../functions/src/protocol.ts";
import type { Board, Decision, Personal, RoomMode } from "../functions/src/protocol.ts";
import { api, connect, credentials, db, firestoreApi, lockRoom, operationId, previewRoute, rememberRoom, roomKey, url } from "./firebase";
import type { Session } from "./firebase";
import { Dialog, JoinCode, Roster, Rules, Summary, Table, Winner, PublicEvents } from "./ui";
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
  const [entryRetry, setEntryRetry] = useState<(() => void) | null>(null);
  const [roomIssue, setRoomIssue] = useState("");
  const [leaseIssue, setLeaseIssue] = useState("");
  const [personalIssue, setPersonalIssue] = useState("");
  const [watchAttempt, setWatchAttempt] = useState(0);
  const [pollRoom, setPollRoom] = useState(false);
  const [canPoll, setCanPoll] = useState(false);
  const retryWatch = () => {
    setPollRoom(canPoll || (pollRoom && !roomIssue));
    setWatchAttempt(x => x + 1);
  };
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
    release.current?.(); release.current = null;
    try { localStorage.removeItem(roomKey); } catch { /* storage can be blocked */ }
    pending.current = null; previous.current = null;
    setRoomIssue(""); setLeaseIssue(""); setPersonalIssue(""); setEntryRetry(null);
    setPollRoom(false); setCanPoll(false);
    setSession(null); setBoard(null); setPersonal(null); setPresence({}); setConfirm(null); setScreenLink(""); setPreviewing(false); setPreviewLink(""); setSyncing(false);
    if (display) location.assign("/play/secret-hitler");
  }

  useEffect(() => {
    if (!session) return;
    setSyncing(true);
    if (!online) {
      setRoomIssue(message(new AppError("unavailable"), "watchRoom"));
      return;
    }
    setRoomIssue("");
    const at = firestoreApi.doc(db, "secretHitlerRooms", session.code);
    let active = true;
    let deadline: number | undefined;
    let pollTimer: number | undefined;
    let unsubscribe: (() => void) | undefined;
    let directory: (() => void) | undefined;
    const stop = () => {
      active = false;
      window.clearTimeout(deadline);
      window.clearTimeout(pollTimer);
      unsubscribe?.();
      directory?.();
    };
    const fail = (e: unknown) => {
      if (!active) return;
      stop();
      setSyncing(true);
      setCanPoll(["roomTimeout", "unavailable", "deadline-exceeded"].includes(errorReason(e)));
      setRoomIssue(message(e, pollRoom ? "readRoom" : "watchRoom"));
    };
    if (pollRoom) {
      const poll = async () => {
        try {
          const fresh = await api.room(credentials(session.code));
          if (!active) return;
          setBoard(fresh.board);
          setPresence(fresh.presence);
          setSyncing(false);
          pollTimer = window.setTimeout(poll, 3000);
        } catch (e) { fail(e); }
      };
      void poll();
      return stop;
    }
    const waitForServer = () => {
      if (deadline === undefined) deadline = window.setTimeout(() => fail(new AppError("roomTimeout")), 10_000);
    };
    waitForServer();
    unsubscribe = firestoreApi.onSnapshot(at, { includeMetadataChanges: true }, snap => {
      if (!active) return;
      if (snap.metadata.fromCache) {
        setSyncing(true);
        waitForServer();
        return;
      }
      if (!snap.exists()) {
        fail(new AppError("notFound"));
        return;
      }
      window.clearTimeout(deadline);
      deadline = undefined;
      setBoard(snap.data() as Board);
      setSyncing(false);
      setCanPoll(false);
      setRoomIssue("");
    }, fail);
    directory = firestoreApi.onSnapshot(firestoreApi.collection(at, "presence"), snap => {
      if (active) setPresence(Object.fromEntries(snap.docs.map(entry => [entry.id, entry.get("until") as number])));
    }, e => { if (active) { setPresence({}); fail(e); } });
    return stop;
  }, [session, online, watchAttempt, pollRoom]);

  useEffect(() => {
    if (!session || !online) return;
    let active = true;
    const beat = async () => {
      try {
        await api.heartbeat(credentials(session.code));
        if (active) setLeaseIssue("");
      }
      catch (e) {
        if (!active) return;
        const key = errorReason(e);
        if (["busy", "device", "forbidden", "notFound", "auth", "sessionInvalid", "closed", "permission-denied"].includes(key)) {
          setLeaseIssue(message(e, "heartbeat"));
        }
      }
    };
    void beat();
    const timer = window.setInterval(() => void beat(), timing.heartbeat);
    const wake = () => { if (!document.hidden) void beat(); };
    document.addEventListener("visibilitychange", wake);
    return () => { active = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", wake); };
  }, [session, online, watchAttempt]);

  useEffect(() => {
    setPersonalIssue("");
    if (!session?.seat || !board || (session.mode === "host" && board.mode === "shared") || previewing || !online || syncing || (!combinedHost && tab !== "player") || board.paused || board.phase === "lobby" || terminal(board)) return;
    let active = true;
    const fetch = () => api.personal(credentials(session.code)).then(value => {
      if (active) {
        setPersonal(value);
        setPersonalIssue("");
      }
    }).catch(e => { if (active) setPersonalIssue(message(e, "readPersonal")); });
    void fetch();
    const retry = window.setInterval(() => { if (!document.hidden) void fetch(); }, timing.heartbeat);
    return () => { active = false; window.clearInterval(retry); };
  }, [session, board?.epoch, combinedHost, online, syncing, tab, previewing, watchAttempt]);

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
    if (!session || flight.current) return;
    setError(""); setBusy(true); flight.current = true;
    const old = pending.current;
    const same = old?.epoch === epoch && JSON.stringify(old.decision) === JSON.stringify(d);
    const request = same ? old : {
      ...credentials(session.code), decision: d, epoch, version, id: operationId(), sequence: sequence.current
    };
    pending.current = request;
    try {
      const result = await api.act(request);
      sequence.current = Math.max(sequence.current, result.sequence + 1);
      if (d.kind === "vote") setPersonal(p => p?.epoch === epoch ? { ...p, vote: d.yes } : p);
      pending.current = null;
    } catch (e) {
      setError(message(e, d.kind === "vote" ? "vote" : "act"));
      const key = errorReason(e);
      if (["stale", "paused", "phase", "already", "target", "forbidden", "notReady"].includes(key)) pending.current = null;
      // Reconcile a lost response against the server without submitting a second decision.
      try {
        const restored = await api.enter(credentials(session.code));
        if (restored.nextSequence > sequence.current) pending.current = null;
        sequence.current = restored.nextSequence;
      } catch { /* the same operation can safely be retried after reconnecting */ }
    } finally { flight.current = false; setBusy(false); }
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
      const link = new URL("/play/secret-hitler", location.origin);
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
      const link = new URL("/play/secret-hitler", location.origin);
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
  const livePersonal = (combinedHost || tab === "player") && online && !syncing && !board?.paused &&
    personal?.epoch === board?.epoch && personal?.match === board?.match ? personal : null;
  const controls = session && board ? { board, personal: livePersonal, seat: session.seat, busy: busy || !online || syncing || Boolean(leaseIssue), send } : null;
  const host = session?.mode === "host";
  const guest = session?.mode === "player" || (!session && invitation && !display);
  const shared = board?.mode === "shared";
  const isDisplay = tab === "screen" || display || (shared && host);
  const personalOnly = shared && !isDisplay;
  const manages = host && (combinedHost || shared || tab === "host");

  const fixedBoard = shared && host && controls;
  const offline = "انقطع الاتصال. ستُستأنف المزامنة عند عودته.";
  const syncIssue = roomIssue || leaseIssue || personalIssue;
  const errorMessage = syncIssue ? <p className="notice" role="alert">
    {syncIssue} <button className="plain" disabled={!online} onClick={retryWatch}>إعادة المحاولة</button>
  </p> : error && <p className="notice" role="alert">{error} {entryRetry ?
    <button className="plain" disabled={busy || !online} onClick={entryRetry}>إعادة المحاولة</button> :
    <button className="plain" onClick={() => setError("")}>إخفاء</button>}</p>;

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
      {guest ? <span className="wordmark"><span aria-hidden="true">✦</span> هتلر السري</span> :
        <a className="wordmark" href="/" aria-label="هتلر السري، الصفحة الرئيسية"><span aria-hidden="true">✦</span> هتلر السري</a>}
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
          <h1>هتلر<br /><em>السري</em></h1>
          <p>شكّلوا الحكومة، صوّتوا، واكشفوا هتلر قبل أن يصل إلى المستشارية.</p>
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
        error={errorMessage} notice={!online ? offline : syncing ? "جارٍ مزامنة المباراة مع الخادم…" :
          board?.paused ? "المباراة متوقفة مؤقتًا." : !terminal(fixedBoard.board) && !connected.has("host") ? "المضيف غير متصل." : null} />}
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
        {syncing && online && !roomIssue && <p className="notice" role="status">جارٍ مزامنة المباراة مع الخادم…</p>}
        {board.paused && <p className="notice" role="status">المباراة متوقفة مؤقتًا.</p>}
        {!terminal(board) && !connected.has(board.mode ? "host" : board.hostSeat ?? "host") && <p className="notice">المضيف غير متصل.</p>}
        <div className={"room-grid " + (board.phase === "lobby" ? "lobby " : "") + (personalOnly ? "personal-only" : "")}>
          <div className="main-column">
            {manages && <Host {...controls} compact={combinedHost} screen={() => void pair()} actions={previewAction} />}
            {!isDisplay && (combinedHost || tab === "player") && !terminal(board) && <Player {...controls} />}
            {terminal(board) ? (personalOnly ? <Winner board={board} compact /> : <Summary board={board} />) :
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
      <div className="choices"><button disabled={busy || board?.epoch !== confirm.epoch} onClick={() => {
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

createRoot(document.getElementById("root")!).render(previewRoute ? <PreviewLinkPage /> : <App />);
