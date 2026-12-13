import { powers } from "../functions/src/protocol.ts";
import type { Count, Policy } from "../functions/src/protocol.ts";
import { policyAr, powerAr, powerMark } from "./strings";

export function PolicyFace({ policy }: { policy: Policy }) {
  return <span className={"policy-face " + policy}>
    <span className="policy-emblem" aria-hidden="true">{policy === "liberal" ? "✺" : "✦"}</span>
    <strong>قانون {policyAr[policy]}</strong>
    <span className="print-lines" aria-hidden="true" />
  </span>;
}

export function PolicyBack() {
  return <span className="policy-back" aria-label="ظهر بطاقة قانون"><span aria-hidden="true">❖</span></span>;
}

function Tracker({ failed }: { failed: number }) {
  return <div className="tracker" aria-label={"إخفاقات الانتخابات " + failed + " من 3"}>
    <strong>إخفاقات الانتخابات</strong>
    <span aria-hidden="true">{[1, 2, 3].map(i => <i key={i} className={i <= failed ? "marked" : ""}>{i}</i>)}</span>
    <small>اعتماد تلقائي عند الإخفاق الثالث</small>
  </div>;
}

export function PolicyBoard({ policy, count, enacted = 0, failed }: {
  policy: Policy; count?: Count | null; enacted?: number; failed?: number;
}) {
  const fascist = policy === "fascist";
  const steps = fascist ? 6 : 5;
  const band = count && (count <= 6 ? "٥–٦" : count <= 8 ? "٧–٨" : "٩–١٠");
  return <section className={"policy-board " + policy} aria-label={"لوحة " + (fascist ? "الانقلابيين" : "الجمهوريين")}>
    <header className="policy-board-head">
      <span className="board-crest" aria-hidden="true">{fascist ? "✦" : "✺"}</span>
      <h2>{fascist ? "القوانين الانقلابية" : "القوانين الجمهورية"}</h2>
      <b>{enacted} / {steps}</b>
      {fascist && band && <span>{band} لاعبين</span>}
    </header>
    {fascist && <p className={"hitler-line" + (enacted >= 3 ? " enabled" : "")}>
      بعد القانون الثالث، يفوز الانقلابيون إذا انتُخب الطاغية مستشارًا
    </p>}
    <ol className="policy-track">
      {Array.from({ length: steps }, (_, i) => {
        const power = fascist && count ? powers[count][i] : null;
        const victory = i + 1 === steps ? (fascist ? "فوز الانقلابيين" : "فوز الجمهوريين") : null;
        const veto = fascist && i === 4;
        return <li key={i} data-slot={i + 1} data-power={power ?? undefined} data-veto={veto || undefined}
          className={i < enacted ? "placed" : ""}>
          <span className="slot-count">{i + 1}</span>
          {i < enacted ? <PolicyFace policy={policy} /> : <div className="slot-inscription">
            <b aria-hidden="true">{power ? powerMark[power] : victory ? "✺" : "·"}</b>
            <small>{power ? powerAr[power] : victory}</small>
          </div>}
          {i < enacted && (power || victory) && <small className="slot-caption">{power ? powerAr[power] : victory}</small>}
          {veto && <small className={"veto-band" + (enacted >= 5 ? " enabled" : "")}>حق النقض</small>}
        </li>;
      })}
    </ol>
    {!fascist && failed !== undefined && <Tracker failed={failed} />}
  </section>;
}
