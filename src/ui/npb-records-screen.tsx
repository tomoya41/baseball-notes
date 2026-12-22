import { useEffect, useState } from "react";
import { ArrowLeftRight, ChevronRight, ClipboardList, Flag, ChartNoAxesCombined, Trophy } from "lucide-react";
import { Link } from "react-router-dom";
import type { GameSurfaceReader } from "../application/game-surface";
import type { NpbRecords } from "../domain/npb-records";
import { readinessReasonLabel } from "../presentation/baseball-language";
import { DataState, LoadingSkeleton, MetricLabel } from "./components";
import "./npb-personal-records.css";

const metricNames = { HR: "本塁打", H: "安打", RBI: "打点", SB: "盗塁", SO: "奪三振", W: "勝利", SV: "セーブ", HLD: "ホールド" } as const;

export function RecordsView({ payload }: { payload: NpbRecords }) {
  return <>
    <p className="records-scope">{payload.season}年 · 公式戦 · 保存済み成績 <time dateTime={payload.effectiveDate}>{payload.effectiveDate}まで</time></p>
    {payload.readiness !== "ready" ? <section className="records-gate" aria-labelledby="records-gate-title">
      <span className="records-status-label">順位の公開待ち</span>
      <h2 id="records-gate-title">{payload.season}年シーズン集計を確認中</h2>
      <p>試合の収録状況と規定到達を確認できた時点で、順位を掲載します。</p>
      <details className="records-gate-detail"><summary>確認している条件</summary>
        <p>シーズンの収録 {payload.coverage === "complete" ? "確認済み" : "確認中"} · 規定到達 {payload.qualifierStatus === "verified" ? "確認済み" : "確認中"}</p>
        {payload.reasons.length > 0 && <ul>{[...new Set(payload.reasons)].map(reason => <li key={reason}>{readinessReasonLabel(reason)}</li>)}</ul>}
      </details>
    </section> : <div className="records-categories">{payload.categories.map(category => <section className="records-category" key={`${category.role}:${category.metric}`}>
      <header><div><p className="eyebrow">{category.role === "batting" ? "打撃" : "投球"}</p><h2>{metricNames[category.metric]}</h2></div><MetricLabel metric={category.metric} label={`${category.metric}の見方`} /></header>
      {category.rows.length ? <ol className="records-ranking">{category.rows.map(row => <li key={row.playerId}>
        <Link to={`/NPB/players/${encodeURIComponent(row.playerId)}`}>
          <span className="records-rank"><strong>{row.rank}</strong><small>位</small></span>
          <span className="records-player-name">{row.displayName}</span>
          <strong className="records-value">{row.value.toLocaleString("ja-JP")}</strong>
        </Link>
      </li>)}</ol> : <p className="inline-note">この項目の順位は未収録です。</p>}
    </section>)}</div>}
  </>;
}

const recordDestinations = [
  { to: "/NPB/awards", title: "タイトル・表彰", hint: "受賞した選手を年度別に探す", icon: Trophy },
  { to: "/NPB/milestones", title: "シーズンの節目", hint: "達成した選手を探す", icon: Flag },
  { to: "/NPB/history?season=2025", title: "過去の成績を比較", hint: "年度別・球団別", icon: ChartNoAxesCombined },
  { to: "/NPB/talent/2026?view=results&forecast=final", title: "ドラフト結果", hint: "2026年の指名選手", icon: ClipboardList },
  { to: "/NPB/moves", title: "選手の動向", hint: "移籍・FA・契約更改", icon: ArrowLeftRight },
];

export function NpbRecordsScreen({ repository }: { repository: Pick<GameSurfaceReader, "records"> }) {
  const [payload, setPayload] = useState<NpbRecords | null>(null), [error, setError] = useState(false), [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void repository.records().then(value => { if (active) { setPayload(value); setError(false); } }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [repository, attempt]);

  return <div className="screen npb-records-screen">
    <header className="personal-records-heading"><p className="eyebrow">表彰・達成記録</p><h1>記録をたどる</h1></header>
    <nav className="records-paths" aria-label="記録の種類">
      {recordDestinations.map(({ to, title, hint, icon: Icon }) =>
        <Link key={to} to={to}><Icon size={24} aria-hidden="true" /><strong>{title}</strong>
          <small>{hint}</small><ChevronRight aria-hidden="true" size={18} /></Link>)}
    </nav>
    <section className="records-season-section" aria-labelledby="records-season-title">
      <div className="personal-section-heading"><h2 id="records-season-title">シーズン記録</h2><span>公式戦</span></div>
      {error ? <><DataState kind="source-unavailable" title="記録データを読み込めません" /><button type="button" className="button button--secondary" onClick={() => { setError(false); setPayload(null); setAttempt(value => value + 1); }}>再試行</button></> : payload ? <RecordsView payload={payload} /> : <LoadingSkeleton />}
    </section>
  </div>;
}
