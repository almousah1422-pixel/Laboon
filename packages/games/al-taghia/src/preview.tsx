import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import type { Board } from "../functions/src/protocol";
import { api, connect, url } from "./firebase";
import { SharedDisplay } from "./shared";
import { errorReason, message } from "./strings";

export function Preview({ board, online, actions, notice }: {
  board?: Board; online: Set<string>; actions: ReactNode; notice?: string;
}) {
  return <div className="app display board-display preview-page">
    <header className="mast">
      <span className="wordmark">معاينة الشاشة المشتركة</span>
      <nav aria-label="خيارات المعاينة">{actions}</nav>
    </header>
    <main>
      {board ? <SharedDisplay preview board={board} online={online} notice={notice} /> :
        <p className="notice" role="status">{notice || "جارٍ تحميل المعاينة…"}</p>}
    </main>
  </div>;
}

export function PreviewLinkPage() {
  const code = (url.searchParams.get("room") ?? "").toUpperCase();
  const key = new URLSearchParams(url.hash.slice(1)).get("view") ?? "";
  const [state, setState] = useState<Awaited<ReturnType<typeof api.preview>>>();
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    let timer: number | undefined;
    let failures = 0;
    const poll = async () => {
      if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code) || !/^[0-9a-f]{64}$/.test(key)) {
        setNotice("رابط المعاينة غير صالح.");
        return;
      }
      try {
        await connect();
        const response = await api.preview({ code, key });
        if (!active) return;
        failures = 0;
        setState(response);
        setNotice("");
      } catch (error) {
        if (!active) return;
        failures++;
        setNotice(message(error, "readPreview"));
        if (errorReason(error) === "previewExpired") {
          setState(undefined);
          return;
        }
      }
      if (active) timer = window.setTimeout(poll, failures ? Math.min(20_000,3500 * 2 ** Math.min(failures,3)) : 3500);
    };
    void poll();
    return () => { active = false; window.clearTimeout(timer); };
  }, [code, key]);
  return <Preview board={state?.board} online={new Set(state?.online)} notice={notice}
    actions={<a className="button" href="/">العودة إلى اللعبة</a>} />;
}
