import { useSyncExternalStore } from "react";
import { applyWebUpdate, checkWebUpdate, subscribeWebOffline, webOfflineState } from "../app/web-offline";
import { isAndroid } from "../app/platform";

function UpdateAction({ applying }: { applying: boolean }) {
  return <button type="button" disabled={applying} onClick={applyWebUpdate}>{applying ? "更新中…" : "更新する"}</button>;
}

export function WebAppUpdateNotice() {
  const state = useSyncExternalStore(subscribeWebOffline, webOfflineState, webOfflineState);
  if (!state.updateAvailable) return null;
  return <aside className="runtime-status" aria-label="アプリの更新"><span>新しいバージョンがあります。</span>{" "}
    <UpdateAction applying={state.applying} />
    {state.failed && <span role="status"> 更新できませんでした。通信状態を確認して再試行してください。</span>}
  </aside>;
}

const checkText = {
  idle: "", unavailable: "", checking: "更新を確認しています。", installing: "アプリを準備しています。",
  checked: "新しいバージョンは見つかりませんでした。",
  error: "更新を確認できませんでした。通信が安定してからもう一度お試しください。",
};

export function WebOfflineInfo() {
  const state = useSyncExternalStore(subscribeWebOffline, webOfflineState, webOfflineState);
  if (isAndroid() || typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  const busy = state.check === "checking" || state.check === "installing";
  return <section className="web-update-settings">
    <h2>アプリの更新とオフライン利用</h2>
    {state.check !== "unavailable" && <>
      <p role="status">{state.updateAvailable ? "新しいバージョンがあります。" : checkText[state.check]}</p>
      {state.updateAvailable ? <UpdateAction applying={state.applying} /> :
        <button type="button" onClick={checkWebUpdate} disabled={busy}>アプリの更新を確認</button>}
    </>}
    <p>{state.ready ? "オフラインでも保存済みの成績を確認できます。未取得の成績には通信が必要です。" :
      state.failed ? "オフライン起動の準備ができていません。" :
      "通信がある状態でアプリを開くと、オフラインでも利用できるようになります。"}</p>
    <p>ブラウザーの保存データを削除すると、オフライン用のデータも消えます。</p>
  </section>;
}
