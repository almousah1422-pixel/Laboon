import { useState } from "react";
import type { ReactNode } from "react";
import type { Board } from "../functions/src/protocol";
import { Host } from "./play";
import type { Controls } from "./play";
import { Dialog, Government, JoinCode, PolicyBoards, PublicEvents, Roster, Summary, Winner } from "./ui";
import { phaseAr } from "./strings";

export function SharedDisplay({ board, online, notice, error, remove, toolbar, preview = false }: {
  board: Board; online: Set<string>; notice?: ReactNode; error?: ReactNode;
  remove?: (id: string) => void; toolbar?: ReactNode; preview?: boolean;
}) {
  const ended = ["finished", "cancelled", "closed"].includes(board.phase);
  return <section className={"shared-room" + (preview ? " shared-readonly" : "")}>
    <header className="shared-phase">
      <h1>{phaseAr[board.phase]}</h1>
      <span>الغرفة <b dir="ltr">{board.code}</b>{board.round ? " · الجولة " + board.round : ""}</span>
      <div className="shared-notice">{error || <span role="status">{notice}</span>}</div>
    </header>
    <div className="shared-floor">
      {board.phase === "lobby" && !preview ? <div className="shared-invite"><JoinCode code={board.code} /></div> :
        <div className="shared-boards" data-ended={ended}>
          <div className="shared-status">
            {!ended && <Government board={board} />}
            <div className="shared-events">
              {ended ? <Winner board={board} compact /> : <PublicEvents board={board} compact />}
            </div>
          </div>
          {!ended && <PolicyBoards board={board} />}
        </div>}
      <Roster board={board} online={online} shared remove={remove} />
    </div>
    {toolbar}
  </section>;
}

export function SharedRoom({ controls, online, notice, error, screen, leave, preview }: {
  controls: Controls; online: Set<string>; notice: ReactNode; error: ReactNode;
  screen: () => void; leave: () => void; preview?: () => void;
}) {
  const { board, busy, send } = controls;
  const ended = ["finished", "cancelled", "closed"].includes(board.phase);
  const [summary, setSummary] = useState(false);
  return <>
    <SharedDisplay board={board} online={online} notice={notice} error={error}
      remove={board.phase === "lobby" && !busy ? id => send({ kind: "remove", target: id }, "إزالة هذا اللاعب من غرفة الانتظار؟") : undefined}
      toolbar={<Host {...controls} screen={screen} actions={<>
        {preview && <button className="outline" onClick={preview}>معاينة الشاشة المشتركة</button>}
        {ended && <button className="outline" onClick={() => setSummary(true)}>شخصيات اللاعبين</button>}
        {board.phase === "closed" && <button className="outline" onClick={leave}>العودة إلى البداية</button>}
      </>} />} />
    {summary && ended && <Dialog title="شخصيات اللاعبين" onClose={() => setSummary(false)}><Summary board={board} /></Dialog>}
  </>;
}
