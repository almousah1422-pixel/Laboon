import { useEffect, useRef, useState } from "react";
import type { Decision, Board, Personal, Role } from "../functions/src/protocol.ts";
import { Portrait, seatName } from "./ui";
import { PolicyFace } from "./boards";
import { phaseAr, policyAr, powerAr, roleAr } from "./strings";

export type Controls = {
  board: Board; personal: Personal | null; seat: string | null; busy: boolean;
  send: (decision: Decision, confirm?: string) => void;
};
function Hold({ role, children }: { role: Role; children: React.ReactNode }) {
  const [shown, setShown] = useState(false);
  const timer = useRef<number>(0);
  const hide = () => { window.clearTimeout(timer.current); setShown(false); };
  const start = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setShown(true), 420);
  };
  useEffect(() => {
    window.addEventListener("blur", hide);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.clearTimeout(timer.current);
      window.removeEventListener("blur", hide);
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
  return <div className="role-control">
    <button className="seal hold" onPointerDown={e => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId); start();
    }} onPointerUp={hide} onPointerCancel={hide} onLostPointerCapture={hide}
      onKeyDown={e => { if ([" ", "Enter"].includes(e.key)) { e.preventDefault(); if (!e.repeat) start(); } }}
      onKeyUp={hide} onBlur={hide} onContextMenu={e => e.preventDefault()}
      aria-describedby="hold-hint">كشف شخصيتي</button>
    <small id="hold-hint">اضغط مطوّلًا. تختفي البطاقة عند رفع إصبعك.</small>
    {shown && <div className="role-reveal" aria-live="polite"><Portrait role={role} />{children}</div>}
  </div>;
}

export function Player({ board: b, personal: p, seat, busy, send }: Controls) {
  const self = b.seats.find(s => s.id === seat);
  if (!self) return null;
  const actions = !busy && !b.paused && self.alive;
  const president = b.president === self.id;
  const governor = b.chancellor === self.id;
  const opts = (ids: string[], kind: "nominate" | "target") => <div className="choices">
    {ids.map(id => <button key={id} disabled={!actions} onClick={() => send({ kind, target: id })}>{seatName(b, id)}</button>)}
  </div>;
  return <section className="paper player">
    <h2>{self.name}</h2>
    {p?.role && <Hold role={p.role}>
      {p.allies.length > 0 && <ul>{p.allies.map(a => <li key={a.id}>{seatName(b, a.id)} · {roleAr[a.role]}</li>)}</ul>}
    </Hold>}
    {!self.alive ? <p className="event">خرجت من المباراة. يمكنك متابعة الشاشة إلى أن تنتهي.</p> :
      <div className="player-action" key={b.epoch}>
        {b.phase === "roles" && <button disabled={!p?.role || self.ready || !actions} onClick={() => send({ kind: "ready" })}>
          {self.ready ? "تم تأكيد الاطلاع" : "اطلعت على شخصيتي"}</button>}
        {b.phase === "lobby" && <p>بانتظار بدء توزيع الشخصيات.</p>}
        {b.phase === "nomination" && president && <><h3>اختر المستشار المرشّح</h3>{opts(b.eligible, "nominate")}</>}
        {b.phase === "vote" && <><h3>هل توافق على هذه الحكومة؟</h3>
          <p>{seatName(b, b.president)} · {seatName(b, b.chancellor)}</p>
          <div className="choices vote">
            <button className="liberal" aria-pressed={p?.vote === true} disabled={!actions} onClick={() => send({ kind: "vote", yes: true })}>أوافق</button>
            <button className="fascist" aria-pressed={p?.vote === false} disabled={!actions} onClick={() => send({ kind: "vote", yes: false })}>أرفض</button>
          </div>
          {b.voted.includes(self.id) && <small>سُجّل صوتك. يمكنك تغييره حتى يكتمل التصويت.</small>}
        </>}
        {((b.phase === "president" && president) || (b.phase === "chancellor" && governor)) && <>
          <h3>اختر بطاقة لاستبعادها</h3>
          {!p?.hand.length && <p>جارٍ تحميل بطاقاتك…</p>}
          <div className="cards">{p?.hand.map((card, index) => <button className="policy-card" key={index}
            disabled={!actions} onClick={() => send({ kind: "discard", index },
              governor ? "استبعاد القانون " + policyAr[card] + " واعتماد البطاقة المتبقية؟" : "استبعاد القانون " + policyAr[card] + "؟")}>
            <PolicyFace policy={card} />
          </button>)}</div>
          {p?.canVeto && <button className="outline" disabled={!actions} onClick={() => send({ kind: "requestVeto" })}>طلب النقض</button>}
        </>}
        {b.phase === "veto" && president && <><h3>هل تقبل طلب النقض؟</h3><div className="choices">
          <button disabled={!actions} onClick={() => send({ kind: "answerVeto", yes: true })}>قبول النقض</button>
          <button className="outline" disabled={!actions} onClick={() => send({ kind: "answerVeto", yes: false })}>رفض النقض</button>
        </div></>}
        {b.phase === "power" && president && b.power && <><h3>{powerAr[b.power]}</h3>{opts(b.targets, "target")}</>}
        {b.phase === "inspect" && president && b.power && <>
          <h3>{powerAr[b.power]}</h3>
          {p?.loyalty && <p className={"event " + p.loyalty.party}>{seatName(b, p.loyalty.id)} · {policyAr[p.loyalty.party]}</p>}
          <div className="cards">{p?.hand.map((card, index) =>
            <div key={index} aria-label={"البطاقة " + (index + 1) + "، قانون " + policyAr[card]}><PolicyFace policy={card} /></div>)}</div>
          <button disabled={!actions || (!p?.loyalty && !p?.hand.length)} onClick={() => send({ kind: "seen" })}>تم الاطلاع</button>
        </>}
      </div>}
  </section>;
}

export function Host({ board: b, busy, send, screen, actions, compact = false }: Controls & {
  screen: () => void; actions?: React.ReactNode; compact?: boolean;
}) {
  const active = !["lobby", "finished", "cancelled", "closed"].includes(b.phase);
  const canPlay = !busy && !b.paused;
  return <section className={"paper host-controls" + (compact ? " host-toolbar" : "")}>
    {compact ? <div className="host-heading"><h2>لوحة المضيف</h2><p>{phaseAr[b.phase]} · {b.hostName}</p></div> :
      <><h2>لوحة المضيف</h2><p>{phaseAr[b.phase]} · {b.hostName}</p></>}
    <div className="choices">
      {b.phase === "lobby" && <button disabled={!canPlay || b.seats.length < 5 || b.hostPhonePending} onClick={() => send({ kind: "deal" })}>توزيع الشخصيات</button>}
      {b.phase === "roles" && <button disabled={!canPlay || b.seats.some(s => !s.ready)} onClick={() => send({ kind: "start" })}>بدء المباراة</button>}
      {["results", "discussion"].includes(b.phase) && <button disabled={!canPlay} onClick={() => send({ kind: "advance" })}>متابعة</button>}
      {active && <button className="outline" disabled={busy} onClick={() => send({ kind: b.paused ? "resume" : "pause" })}>{b.paused ? "استئناف المباراة" : "إيقاف مؤقت"}</button>}
      {active && <button className="danger" disabled={busy} onClick={() => send({ kind: "cancel" }, "إلغاء المباراة الحالية؟ لن يُعلن فائز.")}>إنهاء مبكر</button>}
      {["finished", "cancelled"].includes(b.phase) && <button disabled={busy} onClick={() => send({ kind: "replay" })}>إعادة اللعب</button>}
      {actions}
      {b.phase !== "closed" && <>
        {b.hostPhonePending && <button className="outline" disabled={busy} onClick={screen}>ربط جوال المضيف</button>}
        {!b.mode && <button className="outline" disabled={busy} onClick={screen}>ربط شاشة مشتركة</button>}
        <button className="danger" disabled={busy} onClick={() => send({ kind: "close" }, "إغلاق الغرفة نهائيًا؟ يبقى الملخص متاحًا لمدة ساعة.")}>إغلاق الغرفة</button>
      </>}
    </div>
  </section>;
}
