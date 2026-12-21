import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { Favorite } from "../domain/models";
import { isFollowedNpbEvent, playerEventKinds, playerEventLabels } from "../domain/npb-player-events";
import { readNpbPlayerEventList, type EventListRecord, type PlayerEventList } from "../application/npb-player-event-list";
import { npbEventQuery } from "../domain/npb-event-query";
import { normalizePlayerSearch } from "../domain/npb-player-directory";
import { DataState, LoadingSkeleton, PageHeading } from "./components";
import { npbClubNews, clubNewsUrl } from "../presentation/npb-club-news";
import "./npb-player-events.css";

const names: Record<string, string> = { giants: "巨人", tigers: "阪神", dragons: "中日", carp: "広島", swallows: "ヤクルト", baystars: "DeNA", hawks: "ソフトバンク", fighters: "日本ハム", lions: "西武", marines: "ロッテ", eagles: "楽天", buffaloes: "オリックス" };
const clubName = (id: string) => names[id.split(":").at(-1)!] ?? "球団未確認";
const tradeDirections = [["", "両方向"], ["in", "加入"], ["out", "移籍"]] as const;
function eventFilter(params: URLSearchParams, key: string, value: string) {
  const next = new URLSearchParams(params);
  if (value) next.set(key, value);
  else next.delete(key);
  if (key !== "page") next.delete("page");
  if ((key === "kind" && value !== "trade") || (key === "team" && !value)) next.delete("direction");
  return next;
}
function ClubNews({ team }: { team: string | null }) {
  const selectedUrl = team && clubNewsUrl(team);
  const clubs: [string, string][] = selectedUrl && team ? [[team.slice(9), selectedUrl]] : Object.entries(npbClubNews);
  const links = <ul className="club-official-news">{clubs.map(([id, url]) =>
    <li key={id}><a href={url} target="_blank" rel="noreferrer">{names[id]} ↗</a></li>)}</ul>;
  return <section className="club-news-panel" aria-label="契約更改の球団発表"><h2>球団発表を確認</h2>
    {(!team || team === "npb:team:marines") &&
      <a className="event-official-link" href="https://www.marines.co.jp/news/detail/20261201-03.html" target="_blank" rel="noreferrer">
        <time dateTime="2026-12-01">12月1日</time> · ロッテがジャクソン・ルケーシー両投手との契約合意を発表 ↗
      </a>}
    {team ? links : <details><summary>全12球団の公式ニュース</summary>{links}</details>}
  </section>;
}
function eventClubCaption(event: EventListRecord) {
  if (event.kind === "trade") return clubName(event.fromTeamId!) + " → " + clubName(event.toTeamId!) + "（金銭トレードの記載）";
  const teams = event.relatedTeamIds.map(clubName);
  return event.kind === "fa_agreement" ? teams.join(" → ") : teams.join("・") + "に関する記事記載";
}
function EventEvidence({ event: e, dataset, selected = false }: { event: EventListRecord; dataset: PlayerEventList; selected?: boolean }) {
  const p = dataset.players.find(p => p.playerId === e.playerId)!;
  if (e.profileSource) return <details open={selected || undefined}><summary>記載内容・出典</summary>
    <p>{e.excerpt}</p>
    {e.kind === "fa_agreement" && <p className="inline-note">日付は球団発表日です。NPBの公示日とは異なる場合があります。</p>}
    <a href={e.profileSource.officialUrl} target="_blank" rel="noreferrer">{e.profileSource.officialLabel} ↗</a>
    <p className="inline-note"><a href={e.profileSource.url}>選手記事のこの版・執筆者</a>を要約（<a href={e.profileSource.licenseUrl}>CC BY-SA 4.0</a>） · {new Date(e.profileSource.observedAt).toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo" })}取得</p>
  </details>;
  return <details open={selected || undefined}><summary>記載内容・出典</summary><p>{e.excerpt}</p><p className="inline-note">原文を抜粋・分類し、リンクと脚注を省略。文の一部を抜き出す際は原文の主語を補っています。</p>
    <a href={`https://ja.wikipedia.org/w/index.php?curid=${dataset.source.pageId}&oldid=${e.sourceRevision}`} target="_blank" rel="noreferrer">元記事のこの版・執筆者</a><span> · </span><a href={`https://ja.wikipedia.org/w/index.php?title=${encodeURIComponent(p.article)}&oldid=${p.identityRevision}`} target="_blank" rel="noreferrer">選手ID照合の記事</a>
    <p className="inline-note"><a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a> · 記載文・分類データにも同じ条件が適用されます。</p></details>;
}

function usePlayerEvents(enabled = true) {
  const [dataset, setDataset] = useState<PlayerEventList | null>(null), [failed, setFailed] = useState(false), [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void readNpbPlayerEventList().then(d => { if (active) { setDataset(d); setFailed(false); } }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attempt, enabled]);
  return { dataset, failed, retry: () => { setFailed(false); setAttempt(n => n + 1); } };
}

/** Loaded only when the player-context disclosure is opened. No profile/roster mutation. */
export function NpbPlayerEventHistoryBody({ playerId }: { playerId: string }) {
  const { dataset, failed, retry } = usePlayerEvents();
  if (failed) return <><DataState kind="source-unavailable" title="選手の動きを読み込めません" /><button onClick={retry}>選手の動きを再試行</button></>;
  if (!dataset) return <LoadingSkeleton />;
  const records = dataset.events.filter(e => e.playerId === playerId).slice().sort((a, b) => b.recordedDate.localeCompare(a.recordedDate) || a.id.localeCompare(b.id));
  return <><p className="inline-note">2026年のWikipedia記事の一部です。各記録に日付と出典を示しています。現在の所属や登録の認定ではありません。</p>
    {!records.length ? <p>この選手の出来事は未収録です。契約・移籍・引退がなかったという意味ではありません。</p> : <><p>{records.length}件 · 新しい記載から表示</p><ol className="lifecycle-timeline">{records.slice(0, 5).map(e => <li key={e.id}><h3>{e.recordedDate} · {playerEventLabels[e.kind]}</h3><p>{e.kind === "fa_agreement" ? eventClubCaption(e) : e.kind === "trade" ? `${clubName(e.fromTeamId!)} → ${clubName(e.toTeamId!)}` : e.relatedTeamIds.map(clubName).join("・")}</p><EventEvidence event={e} dataset={dataset} /></li>)}</ol></>}
    <p className="inline-note">戦力外通告・自由契約・引退発表は別の出来事です。一つから別の状態を推定しません。</p><Link to={`/NPB/moves?player=${playerId}`}>この選手の動きを一覧で見る →</Link></>;
}

export function NpbFollowedEventRecordsBody({ favorites }: { favorites: readonly Favorite[] }) {
  const { dataset, failed, retry } = usePlayerEvents();
  if (failed) return <><p role="status">記事記録を読み込めません。</p><button type="button" onClick={retry}>再試行</button></>;
  if (!dataset) return <LoadingSkeleton />;
  const records = dataset.events.filter(e => isFollowedNpbEvent(e, favorites))
    .sort((a, b) => b.recordedDate.localeCompare(a.recordedDate) || a.id.localeCompare(b.id));
  const visible = records.slice(0, 3);
  const sources = new Map(visible.map(e => {
    const source = e.profileSource;
    const url = source?.url ?? dataset.source.url;
    const label = source ? dataset.players.find(p => p.playerId === e.playerId)!.name + "の記事" : "Wikipedia年表";
    return [url, { label, observedAt: source?.observedAt ?? dataset.observedAt }];
  }));
  return <>
    {records.length ? <ol className="row-list">{visible.map(e => {
      const player = dataset.players.find(p => p.playerId === e.playerId)!;
      const query = new URLSearchParams({ player: e.playerId, event: e.id });
      return <li key={e.id}><Link className="player-row" to={`/NPB/moves?${query}`}><span className="player-row__body">
        <strong>{player.name}</strong><small>{playerEventLabels[e.kind]} · {e.relatedTeamIds.map(clubName).join("・")}</small>
      </span><time dateTime={e.recordedDate}>{e.recordedDate.slice(5).replace("-", "/")}</time></Link></li>;
    })}</ol> : <p>フォローに関連する記事記載は未収録です。</p>}
    {sources.size > 0 && <details className="source-note">
      <summary>収録範囲・出典</summary>
      <p>Wikipediaから一部収録（<a href={dataset.source.licenseUrl}>CC BY-SA 4.0</a>）</p>
      {[...sources].map(([url, source]) => <p key={url}><a href={url}>{source.label}</a> · {new Date(source.observedAt).toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo" })}取得</p>)}
    </details>}
    <Link className="section-action" to="/NPB/moves?follow=1">フォロー中の選手・球団の動きを見る →</Link>
  </>;
}

export function NpbPlayerEventsScreen({ favorites = [] }: { favorites?: Favorite[] }) {
  const [params, setParams] = useSearchParams();
  const { valid, kind, team, direction, player, event, query, follow, requestedPage } = npbEventQuery(params);
  const { dataset, failed, retry } = usePlayerEvents(valid);
  const change = (key: string, value: string) => setParams(previous => eventFilter(previous, key, value));
  const matching = dataset?.events.filter(e =>
    (!kind || e.kind === kind) &&
    (!team || (direction ? e[direction === "in" ? "toTeamId" : "fromTeamId"] === team : e.relatedTeamIds.includes(team))) &&
    (!player || e.playerId === player) &&
    (!event || e.id === event) &&
    (!query || normalizePlayerSearch(dataset.players.find(p => p.playerId === e.playerId)!.name).includes(normalizePlayerSearch(query))) &&
    (!follow || isFollowedNpbEvent(e, favorites))
  ) ?? [];
  const page = Math.min(Number(requestedPage), Math.max(1, Math.ceil(matching.length / 15))), visible = matching.slice((page - 1) * 15, page * 15);
  return <div className="screen"><PageHeading eyebrow="NPB · 2026年" title="選手の動き" />
    {valid && <nav className="event-topics" aria-label="選手の動きの種類">{([["","すべて"],["fa_declaration","FA権行使の表明"],["fa_agreement","FA契約合意"],["contract_renewal","契約更改"],["trade","トレード"],["nonrenewal_notice","戦力外"],["release","自由契約"],["retirement_announcement","引退"]] as const).map(([value,label])=><Link key={value} to={`?${eventFilter(params,"kind",value)}`} aria-current={(kind??"")===value?"page":undefined}>{label}</Link>)}</nav>}
    {valid && kind === "fa_declaration" && <a className="section-action event-official-link" href="https://npb.jp/announcement/2026/fa_filed.html" target="_blank" rel="noreferrer">2026年のFA宣言選手をNPB公式で確認 <span aria-hidden="true">↗</span></a>}
    {valid && kind === "fa_agreement" && <a className="section-action event-official-link" href="https://npb.jp/announcement/2026/fa_signed.html" target="_blank" rel="noreferrer">契約締結合意のNPB公示 <span aria-hidden="true">↗</span></a>}
    {!valid ? <DataState kind="unsupported" title="年度・選手・球団・絞り込み条件を確認してください" /> : failed ? <><DataState kind="source-unavailable" title="選手の動きを読み込めません" /><button type="button" onClick={retry}>再試行</button></> : !dataset ? <LoadingSkeleton /> : <>
      <p className="inline-note">一部収録 · {dataset.players.length}人・{dataset.events.length}件</p>
      {event && <button type="button" className="text-button" onClick={() => change("event", "")}>この記録の指定を解除</button>}
      {team && kind === "trade" && <nav className="event-topics event-directions" aria-label={`${clubName(team)}のトレード方向`}>
        <strong>{clubName(team)}</strong>
        {tradeDirections.map(([value, label]) => <Link key={value} to={`?${eventFilter(params, "direction", value)}`} aria-current={(direction ?? "") === value ? "page" : undefined}>{label}</Link>)}
      </nav>}
      <label className="search-field">選手名から探す<input type="search" value={query} maxLength={100} onChange={e => change("q", e.target.value)} /></label>
      <details className="explorer-filters"><summary>絞り込み{kind ? ` · ${playerEventLabels[kind as typeof playerEventKinds[number]]}` : ""}{team ? ` · ${clubName(team)}` : ""}{follow ? " · フォロー" : ""}{matching.length !== dataset.events.length ? ` · ${matching.length}件` : ""}</summary><div className="explorer-filter-grid">
        <label>話題<select value={kind ?? ""} onChange={e => change("kind", e.target.value)}><option value="">すべて</option>{playerEventKinds.map(k => <option key={k} value={k}>{playerEventLabels[k]}{!dataset.events.some(e => e.kind === k) ? "（未収録）" : ""}</option>)}</select></label>
        <label>記事に出てくる球団<select value={team ?? ""} onChange={e => change("team", e.target.value)}><option value="">すべて</option>{Object.entries(names).map(([id, label]) => <option key={id} value={`npb:team:${id}`}>{label}</option>)}</select></label>
        <label><input type="checkbox" checked={follow} onChange={e => change("follow", e.target.checked ? "1" : "")} />フォローに関連する情報</label>
        {player && <p>指定した選手の記事記載に絞っています。<button type="button" onClick={() => change("player", "")}>選手の指定を解除</button></p>}
      </div></details>
      {!matching.length ? <DataState kind="no-data" title={kind==="contract_renewal"?(dataset.events.some(e => e.kind === kind) ? "この条件の契約更改は未収録です" : "契約更改の記録は未収録です"):follow ? "フォローに関連する記事記載は未収録です" : "この条件の記事記載は未収録です"} detail="出来事がなかった、移籍していない、という意味ではありません。" /> : <><p role="status">{matching.length}件 · {page}ページ</p><div className="row-list">{visible.map(e => { const p = dataset.players.find(p => p.playerId === e.playerId)!; return <article className="explorer-result" key={e.id}>
        <p className="inline-note">{e.recordedDate}{e.kind === "fa_agreement" && e.profileSource && " · 球団発表"}</p><h2><Link to={`/NPB/players/${e.playerId}`}>{p.name}</Link> · {playerEventLabels[e.kind]}</h2>
        <p>{eventClubCaption(e)}</p>
        <EventEvidence event={e} dataset={dataset} selected={event === e.id} />
        <div className="hub-links"><Link to={`/NPB/players/${e.playerId}`}>選手ページ →</Link>{e.relatedTeamIds.map(t => <Link key={t} to={`/NPB/teams/${t}`}>{clubName(t)} →</Link>)}</div>
      </article>; })}</div><nav className="explorer-pagination" aria-label="選手の動きのページ"><button disabled={page <= 1} onClick={() => change("page", String(page - 1))}>前へ</button><span>{page} / {Math.ceil(matching.length / 15)}</span><button disabled={page * 15 >= matching.length} onClick={() => change("page", String(page + 1))}>次へ</button></nav></>}
      <details className="source-note"><summary>収録範囲・出典</summary>
        <p>年表の取得日 {new Date(dataset.observedAt).toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo" })} · 参照版 {new Date(dataset.source.revisionAt).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" })}（日本時間）。各記録の参照版は「記載内容・出典」で確認できます。</p>
        <p>現在の所属・登録状況は、NPBや球団の公式発表でご確認ください。</p>
        <p>Wikipediaの年表と選手記事から一部を収録しています。ポスティングの容認・申請・移籍成立は別の出来事です。</p>
      </details>
    </>}
    {valid && kind === "contract_renewal" && !player && !event && !follow && !query && <ClubNews team={team} />}
  </div>;
}
