import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import QRCode from "qrcode";
import { roomInvitationUrl } from "./invitation-url.mjs";
import type { Board, Role } from "../functions/src/protocol.ts";
import { PolicyBack, PolicyBoard, PolicyFace } from "./boards";
import { policyAr, powerAr, powerMark, roleAr, winAr } from "./strings.ts";

type DialogInfo = { title: string; children: ReactNode; onClose: () => void; scrollTitle?: boolean };
export function Dialog({ title, children, onClose, scrollTitle = false }: DialogInfo) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = ref.current;
    const trigger = document.activeElement;
    node?.showModal();
    return () => {
      node?.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);
  const close = <button className="close" aria-label="إغلاق" onClick={onClose}>×</button>;
  return <dialog className={scrollTitle ? "scroll-title" : undefined} ref={ref} onCancel={e => { e.preventDefault(); onClose(); }} aria-labelledby="dialog-title">
    {scrollTitle ? <>
      <div className="dialog-content">
        <header className="dialog-head"><h2 id="dialog-title">{title}</h2>{close}</header>
        {children}
      </div>
    </> : <>
      <header className="dialog-head"><h2 id="dialog-title">{title}</h2>{close}</header>
      {children}
    </>}
  </dialog>;
}
export function Rules() {
  return <article className="rules">
    <h3>فكرة اللعبة</h3><p>لعبة استنتاج ونقاش من 5 إلى 10 لاعبين. يتوزع اللاعبون سرًا بين الليبراليين والفاشيين. هتلر عضو في الفريق الفاشي. يعرف الفاشيون هتلر وبعضهم، ويعرف هتلر حليفه فقط في مباراة من 5 أو 6 لاعبين.</p>
    <h3>الحكومة والتصويت</h3><p>تنتقل الرئاسة حسب ترتيب المقاعد الحية. يختار الرئيس مرشحًا مؤهلًا للمستشارية، ثم يصوّت كل اللاعبين الأحياء، بمن فيهم الرئيس والمستشار المرشح. الترشيح وحده لا يسجل صوتًا. يمكن للرئيس التصويت بالرفض أو الموافقة. تحتاج الحكومة إلى أغلبية مطلقة، والتعادل يعني الرفض.</p>
    <p>تمنع قيود الحكومة السابقة ترشيح رئيسها ومستشارها للمستشارية. إذا بقي خمسة لاعبين أحياء أو أقل يقتصر القيد على المستشار. بعد ثلاثة إخفاقات يُعتمد أعلى قانون تلقائيًا وتُرفع قيود الأهلية، ولا تمنح خانته صلاحية رئاسية. يُصفّر العداد عند اعتماد قانون.</p>
    <h3>التشريع</h3><p>يسحب الرئيس ثلاثة قوانين سرًا ويستبعد أحدها. يستبعد المستشار واحدًا من القانونين المتبقيين ويعتمد الآخر. أبقوا الاختيارات سرية أثناء التشريع. يمكن للحكومة وصف ما حصل بعده، بما في ذلك ادعاء رواية مخالفة.</p>
    <div className="cards rule-cards"><PolicyBack /><PolicyFace policy="liberal" /><PolicyFace policy="fascist" /></div>
    <h3>ألواح القوانين والصلاحيات</h3>
    <p>بطاقات القوانين الفاشية من نوع واحد. تحدد الخانة التي يصل إليها القانون الصلاحية، بحسب عدد اللاعبين عند بدء المباراة.</p>
    <div className="rules-boards">
      <PolicyBoard policy="liberal" failed={0} />
      <PolicyBoard policy="fascist" count={5} />
      <PolicyBoard policy="fascist" count={7} />
      <PolicyBoard policy="fascist" count={9} />
    </div>
    <ul><li><strong>الاطلاع على القوانين.</strong> يشاهد الرئيس أعلى ثلاث بطاقات من رزمة القوانين سرًا، دون تغيير ترتيبها أو استبعادها.</li>
      <li><strong>التحقيق في الانتماء.</strong> يختار الرئيس لاعبًا لمعرفة انتمائه (ليبرالي أو فاشي)، وتظهر النتيجة للرئيس فقط. لا يكشف التحقيق شخصية هتلر، ولا يُحقّق مع لاعب مرتين.</li>
      <li><strong>الانتخابات الاستثنائية.</strong> يختار الرئيس لاعبًا آخر ليكون مرشح الرئاسة في الجولة القادمة. يرشّح هذا اللاعب مستشارًا، ويصوّت الجميع على الحكومة. بعدها يعود ترتيب الرئاسة الطبيعي من بعد الرئيس الذي دعا إلى الانتخابات الاستثنائية.</li>
      <li>الإعدام يُخرج اللاعب من المباراة. يفوز الليبراليون فورًا إذا كان المُعدم هتلر، وتبقى هوية أي لاعب مُعدم آخر سرية حتى النهاية.</li></ul>
    <h3>حق النقض</h3>
    <p>يفتح القانون الفاشي الخامس حق النقض لكل الجلسات اللاحقة. يسحب الرئيس ثلاث بطاقات ويستبعد واحدة، ثم يستطيع المستشار طلب النقض بدل اختيار قانون. يحتاج النقض إلى موافقة الرئيس والمستشار معًا.</p>
    <ol><li>إذا وافق الرئيس، تُستبعد البطاقتان المتبقيتان ويزداد عداد إخفاقات الانتخابات بمقدار واحد. تنتهي الجلسة دون سحب ثلاث بطاقات جديدة، وينتقل الدور إلى الرئيس التالي لإجراء انتخابات جديدة بعد المتابعة.</li>
      <li>إذا بلغ العداد ثلاثة، يُعتمد أعلى قانون من الرزمة تلقائيًا دون تفعيل صلاحية رئاسية، ويُصفّر العداد وتُرفع قيود الأهلية. ثم ينتقل الدور إلى الرئيس التالي إذا لم تنتهِ المباراة.</li>
      <li>إذا رفض الرئيس النقض، يجب على المستشار استبعاد إحدى البطاقتين وإصدار الأخرى.</li></ol>
    <h3>الفوز</h3><p>يفوز الليبراليون بخمسة قوانين ليبرالية أو بإعدام هتلر. ويفوز الفاشيون بستة قوانين فاشية أو بانتخاب هتلر مستشارًا بعد ثلاثة قوانين فاشية على الأقل.</p>
  </article>;
}

export function JoinCode({ code, privateLink }: { code: string; privateLink?: string }) {
  const [qr, setQr] = useState("");
  const [copied, setCopied] = useState(false);
  const link = privateLink ?? roomInvitationUrl(code, location.origin);
  useEffect(() => {
    let active = true;
    void QRCode.toDataURL(link, { width: 220, margin: 2 }).then(data => { if (active) setQr(data); }).catch(() => {});
    return () => { active = false; };
  }, [link]);
  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: "هتلر السري", url: link });
      else { await navigator.clipboard.writeText(link); setCopied(true); }
    } catch { setCopied(false); }
  }
  return <aside className="paper join-code">
    {privateLink ? <p>امسح الرمز بجوال المضيف وحده. يُستخدم رابط المقعد مرة واحدة.</p> :
      <><h2>انضموا إلى الطاولة</h2><strong className="room-code" dir="ltr">{code}</strong></>}
    {qr && <img src={qr} alt={privateLink ? "رمز QR لجوال المضيف" : "رمز QR للانضمام إلى الغرفة"} width="176" height="176" />}
    {!privateLink && <button className="outline" onClick={() => void share()}>{copied ? "نُسخ الرابط" : "مشاركة الرابط"}</button>}
    <input aria-label={privateLink ? "رابط جوال المضيف" : "رابط الغرفة"} className="join-link" dir="ltr" readOnly value={link} onFocus={e => e.currentTarget.select()} />
  </aside>;
}

export const seatName = (board: Board, id: string | null | undefined) =>
  board.seats.find(s => s.id === id)?.name ?? "—";

export function Roster({ board, online, remove, shared = false }: {
  board: Board; online: Set<string>; remove?: (seat: string) => void; shared?: boolean;
}) {
  return <section className="paper roster" data-density={board.seats.length >= 7 ? "compact" : "standard"}>
    <div className="section-title"><h2>المشاركون</h2><span>{board.seats.length} / 10</span></div>
    {board.seats.length === 0 && <p>بانتظار انضمام اللاعبين.</p>}
    <ul>{board.seats.map(s => <li key={s.id} className={s.alive ? "" : "eliminated"}>
      <span className={"presence " + (online.has(s.id) ? "online" : "")} title={online.has(s.id) ? "متصل" : "غير متصل"} />
      <b><bdi>{s.name}</bdi></b>
      <div className="seat-details">
        <span className="seat-label">{s.alive ?
          (s.id === board.president ? "الرئيس" : s.id === board.chancellor ? "المستشار" :
            board.phase === "roles" ? (s.ready ? "جاهز" : "بانتظار التأكيد") : "") : "مُعدم"}</span>
        {!online.has(s.id) && <small>غير متصل</small>}
        {board.phase === "vote" && board.voted.includes(s.id) && <small>صوّت</small>}
        {shared && <SeatResult board={board} id={s.id} />}
      </div>
      {remove && s.id !== board.hostSeat && <button className="outline compact" onClick={() => remove(s.id)}>إزالة</button>}
    </li>)}</ul>
  </section>;
}

function SeatResult({ board, id }: { board: Board; id: string }) {
  const vote = board.ballots?.find(v => v.id === id);
  const revealed = board.revealed.find(r => r.id === id);
  return <>
    {vote && <small className={vote.yes ? "yes" : "no"}>{vote.yes ? "موافق" : "رافض"}</small>}
    {revealed && <small className="seat-role">{roleAr[revealed.role]}</small>}
  </>;
}

export function Government({ board }: { board: Board }) {
  return <div className="government">
      <div><small>الرئيس</small><strong>{seatName(board, board.president)}</strong></div>
      <div><small>{["nomination", "vote", "results"].includes(board.phase) ? "المستشار المرشّح" : "المستشار"}</small><strong>{seatName(board, board.chancellor)}</strong></div>
      <div className="decks"><PolicyBack /><small>رزمة القوانين</small></div>
  </div>;
}

export function PolicyBoards({ board }: { board: Board }) {
  return <>
    <PolicyBoard policy="liberal" enacted={board.liberal} failed={board.tracker} />
    <PolicyBoard policy="fascist" enacted={board.fascist} count={board.startedWith} />
  </>;
}

export function Table({ board }: { board: Board }) {
  return <div className="table">
    <Government board={board} />
    <PolicyBoards board={board} />
    <Tally board={board} key={"vote" + board.round} />
    <PublicEvents board={board} />
  </div>;
}

export function PublicEvents({ board, compact = false }: { board: Board; compact?: boolean }) {
  const recent = board.laws.at(-1);
  const executive = board.executives.at(-1);
  const current = executive?.round === board.round ? executive : undefined;
  return <div className="public-events" role="status">
    {compact && board.phase === "results" && <h2 className="event">{board.approved ? "نجحت الحكومة" : "رُفضت الحكومة"}</h2>}
    {recent?.round === board.round && <p className={"event " + recent.policy} key={"law" + board.laws.length}>
      اعتُمد قانون {policyAr[recent.policy]}{recent.government ? "" : " تلقائيًا"}
    </p>}
    {board.power && <p className="event" key={board.power + board.round}>{powerMark[board.power]} {powerAr[board.power]}
      {current?.target && " · " + seatName(board, current.target)}</p>}
    {board.veto && <p className="event" key={board.veto}>{{
      requested: "طلب المستشار النقض", accepted: "وافقت الحكومة على النقض", rejected: "رفض الرئيس النقض"
    }[board.veto]}</p>}
  </div>;
}

export function Portrait({ role }: { role: Role }) {
  return <div className={"portrait " + role}><div aria-hidden="true" /><strong>{roleAr[role]}</strong></div>;
}
function Tally({ board }: { board: Board }) {
  if (!board.ballots) return null;
  return <section className="paper tally">
    <h2>{board.approved ? "نجحت الحكومة" : "رُفضت الحكومة"}</h2>
    <div>{board.ballots.map(v => <span className={v.yes ? "yes" : "no"} key={v.id}>{seatName(board, v.id)} · {v.yes ? "موافق" : "رافض"}</span>)}</div>
  </section>;
}

export function Winner({ board, compact = false }: { board: Board; compact?: boolean }) {
  const win = board.winner;
  const liberals = win === "liberalPolicies" || win === "hitlerExecuted";
  return <div className={"verdict " + (win ? liberals ? "liberal" : "fascist" : "neutral")}>
    <h2>{win ? (liberals ? "فاز الليبراليون" : "فاز الفاشيون") : board.phase === "closed" ? "أُغلقت الغرفة" : "أُلغيت المباراة"}</h2>
    {!compact && <p>{win ? winAr[win] : board.closedReason === "absent" ? "غاب المضيف لمدة ساعة." :
      board.closedReason === "idle" ? "انتهت مهلة خمول الغرفة." : "أنهى المضيف الجلسة."}</p>}
  </div>;
}

export function Summary({ board }: { board: Board }) {
  return <section className="summary">
    <Winner board={board} />
    <Tally board={board} />
    {board.revealed.length > 0 && <div className="reveals">{board.revealed.map(r =>
      <article key={r.id}><Portrait role={r.role} /><b>{seatName(board, r.id)}</b></article>)}</div>}
    <div className="paper history">
      <h2>ملخص المباراة</h2><h3>القوانين المعتمدة</h3>
      {board.laws.length ? <ol>{board.laws.map((l, i) => <li key={i}>
        الجولة {l.round} · {policyAr[l.policy]} · {l.government ? seatName(board, l.government.president) + " / " + seatName(board, l.government.chancellor) : "تلقائي"}
      </li>)}</ol> : <p>لم تُعتمد قوانين.</p>}
      {board.executives.length > 0 && <><h3>الصلاحيات الرئاسية</h3><ul>{board.executives.map((e, i) => <li key={i}>
        الجولة {e.round} · {powerAr[e.power]} · {seatName(board, e.president)}{e.target && " ← " + seatName(board, e.target)}
      </li>)}</ul></>}
      {board.elections.length > 0 && <><h3>النتائج الإجمالية</h3><ul>{board.elections.map(e => <li key={e.round}>
        الجولة {e.round} · {seatName(board, e.government.president)} / {seatName(board, e.government.chancellor)} · {e.yes} موافق، {e.no} رافض
      </li>)}</ul></>}
    </div>
  </section>;
}
