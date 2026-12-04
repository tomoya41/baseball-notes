import { ContextScoreboard } from "./context-scoreboard";
import {HonorsScreen,PlayerHonors} from "./player-honors";
import { formatThrowBat } from "../presentation/baseball-language";
import { LicensedPlayerPhoto, PlayerPhotoCredits } from "./licensed-player-photo";
import { BattingViewControl } from "./player-display-role";
import { useSeasonDisplayRoles } from "./use-player-display-role";
import { battingView, includesBattingRole } from "../domain/player-display-role";
import { MlbMatchup, MlbSeasonMilestones, SavedSeasonTimeline, SeasonCheckpointSummary } from "./mlb-historical-expansion";
import { mlbProductMetrics } from "../domain/mlb-product-metrics";
import { mlbRecordPlayerRoute } from "../domain/mlb-record-navigation";
import type { ExplorerValues } from "../domain/data-explorer";
import { StatTable } from "./stat-table";
import { historicalPositions, collectedSeasonsLabel } from "../presentation/historical-player";
import { Search } from "lucide-react";
import { lazy, Suspense, useMemo, useState } from "react";
const HistoricalFormScreen = lazy(() => import("./historical-form").then(m => ({ default: m.HistoricalFormScreen })));
const MlbWeeklyScreen = lazy(() => import("./weekly-analysis").then(m => ({default:m.MlbWeeklyScreen})));
const MonthlyScreen = lazy(() => import("./monthly-analysis").then(m => ({default:m.MonthlyScreen})));
import { Link, Navigate, Route, Routes, useLocation, useParams, useSearchParams } from "react-router-dom";
import type { Favorite } from "../domain/models";
import { isVerifiedJapanPlayer } from "../domain/mlb-japan-cohort";
import { CompetitionHeader, DateRibbon, HomeModeNav, Monogram, PlayerTabs, ScoreboardRow, ScoreHero } from "./design-system";
import { matchesMlbPlayerName } from "../domain/mlb-japanese-display";
import { battingAggregate, dateWindow, pitchingAggregate } from "../domain/mlb-historical-aggregate";
import type { DatedBatter, DatedPitcher } from "../domain/mlb-historical-aggregate";
import type { HistoricalGame, HistoricalPlayer } from "../data/mlb-historical";
import { RETROSHEET_ATTRIBUTION } from "../data/source-registry";
import { DataState, FavoriteButton, LoadingSkeleton, PageHeading, SectionHeader, MetricLabel } from "./components";
import { HistoricalAdvancedAnalysis } from "./mlb-historical-advanced";
import { useHistoricalStatic as useStatic, useHistoricalDirectory } from "./use-mlb-historical";
import { ExploreScreen, FutureFeatureScreen, PlayerFutureLinks } from "./future-surfaces";

import { MlbFollowPlayer } from "./mlb-follow-board";
import { CompetitionTabs, CompetitionSelect } from "./historical-competition";
import { HistoricalCompetitionContext, useHistoricalCompetition, historicalRouteCompetition, historicalSearchPath } from "./historical-competition-context";
import { MlbPostseasonScreen, PostseasonPublicationState } from "./postseason";
import { PostseasonAvailabilityContext, usePublishedPostseasonCapabilities, usePostseasonAvailability, hasHistoricalPostseason } from "./postseason-availability";
import { MlbPlayerCompare } from "./player-compare";
import { MlbTeams, MlbTeamHub } from "./team-hub";
import { MlbTeamCompare, SeasonCompare } from "./team-season-compare";
import { PlayerTrends } from "./player-trends";
import type { HistoricalChronology } from "../domain/game-chronology";
import { MlbPersonalDashboard } from "./mlb-personal-dashboard";
import { GameBoxScore, GameJumpNav } from "./game-box-score";
import { GameRecap, GameTeamLinks, PostseasonGameContext } from "./game-story";
import { GameMvp } from "./game-mvp";
import { TeamFavorite, type FavoriteActions } from "./team-favorite";
import { ExplorerLinks, MlbDataExplorer } from "./data-explorer";
import { CollectionButton, MyLibrary } from "./personal-library";
import { MlbSeasonExplorer } from "./season-explorer";
import { DiscoveryNavigation, MlbDiscovery } from "./discovery";
import { StatGlossary } from "./stat-glossary";
import { GameHeading, HeadlineStats, HomeDiscover, PlayerContextBar, PlayerIdentity, PlayerListTools, PlayerQuickActions } from "./signature";

const canonicalGameId = /^mlb:game:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const canonicalPlayerId = /^mlb:player:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
type Season = { season: number; firstDate: string; lastDate: string; games: number; coverage: string; playerCount: number };
type Manifest = { schemaVersion: 1; league: "MLB"; seasons: Season[];
  collectedRecordPeriods?: { id: string; label: string; seasons: number[] }[];
  teams: { id: string; name: string }[]; current2026: "unavailable";
  features?: { directBvp?: string; situationalAnalysis?: string; collectedCountingRecords?: string } };
type Profile = { player: HistoricalPlayer; collectedRange: string;
  collectedRangeTotals: { batting: Record<string, { value: number | null }> | null;
    pitching: Record<string, { value: number | null }> | null };
  seasonTotals: Record<string, { batting: Record<string, { value: number | null }> | null;
    pitching: Record<string, { value: number | null }> | null }>;
  batting: DatedBatter[]; pitching: DatedPitcher[] };
type Schedule = { season: number; date: string; games: {
  id: string; homeTeamId: string; awayTeamId: string; homeRuns: number; awayRuns: number;
  status: "final"; complete: boolean; number: number;
}[] };
type Detail = { game: Omit<HistoricalGame, "batting" | "pitching"> & {
  batting: (HistoricalGame["batting"][number] & { name: string | null })[];
  pitching: (HistoricalGame["pitching"][number] & { name: string | null })[];
} };
type FavoriteTarget = Pick<Favorite, "kind" | "entityId" | "league">;

function Status({ state, missing = "データがありません" }: { state: { status: "loading" | "ready" | "missing" | "error"; retry: () => void }; missing?: string }) {
  return state.status === "loading" ? <LoadingSkeleton /> :
    <><DataState kind={state.status === "error" ? "source-unavailable" : "no-data"}
      title={state.status === "error" ? "データを読み込めません" : missing} />{state.status === "error" && <button className="text-button" type="button" onClick={state.retry}>再読み込み</button>}</>;
}
const format = (value: number | null | undefined) => value === null || value === undefined ? "—" : String(value);
const teamName = (manifest: Manifest, id: string) => manifest.teams.find(team => team.id === id)?.name ?? "球団不明";

export function MlbDataSources() {
  return <div className="screen"><PageHeading eyebrow="BASEBALL NOTES" title="データ提供元" />
    <section className="surface-card"><h2>NPBの保存済みデータ</h2><p>採用済みのnf3データをもとに、試合・選手の成績を表示しています。速報や公式記録の代替ではありません。</p><p>確認できたプロフィール項目のみ表示します。使用許諾を確認できていない顔写真・球団ロゴは使用していません。</p></section>
    <PlayerPhotoCredits /><section className="surface-card"><h2>Retrosheet</h2>
      <p>{RETROSHEET_ATTRIBUTION}</p>
      <p><a href="https://www.retrosheet.org/notice.txt">利用告知</a> · <a href="https://www.retrosheet.org/downloads/csvdownloads.html">配布データ</a></p>
    </section>
    <section className="surface-card"><h2>Chadwick Register</h2>
      <p>Contains information from <a href="https://github.com/chadwickbureau/register">Chadwick Register</a> which is made available under the <a href="https://opendatacommons.org/licenses/by/1-0/">ODC Attribution License 1.0</a>.</p>
      <p>選手IDの照合に使用しています。</p>
    </section>
    <section className="surface-card"><h2>選手名・プロフィール</h2>
      <p>日本語表示名と、一部のNPBプロフィールに<a href="https://www.wikidata.org/">Wikidata</a>の構造化データ（<a href="https://www.wikidata.org/wiki/Wikidata:Licensing">CC0</a>）を利用しています。確認済みの選手IDに紐づく項目だけを表示します。NPBの選手ID照合と一部の生年月日には、上記Chadwick Registerも利用しています。</p>
      <p>一部のNPBプロフィールはWikipediaの項目を抜粋・表記整理しています。該当する項目は<a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>で再利用できます。各プロフィールに元の記事・版と執筆者へのクレジットを記載しています。写真や記事本文は使用していません。</p>
      <p>NPBの過去年度は、WikipediaのNPB一軍年度表から抜粋・表記整理した一部選手の成績です。<Link to="/NPB/history?season=2025">シーズン履歴</Link>に収録年度・元記事の版・執筆者・<a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>を表示しています。全選手の成績、公式通算、試合別成績やランキングではありません。</p>
      <p><Link to="/NPB/moves">選手の動き</Link>はWikipediaの年表・選手記事から一部を収録しています。各項目から原記事の版・執筆者とCC BY-SA 4.0の条件を確認できます。公式発表を直接確認した一覧や、現在の所属・登録の証明ではありません。参照先のニュース本文や画像は収集していません。</p>
      <p>日本人選手は漢字、その他の選手は確認できるカタカナ表記を表示します。表記未確認の選手は原名を表示します。</p>
      <p>日本人選手の絞り込みは、国籍情報とRetrosheet・Chadwickの選手IDを照合し、確認できた選手だけを対象にしています。</p>
    </section></div>;
}
export function MlbHistoricalHome({ manifest, favorites, toggle, saving }: { manifest: Manifest; favorites: Favorite[]; toggle: (target: FavoriteTarget) => void; saving: boolean }) {
  const postseason = usePostseasonAvailability();
  const [params, setParams] = useSearchParams();
  const selectedYear = Number(params.get("season") ?? manifest.seasons.at(-1)!.season);
  const view = ["japan","follow","league"].includes(params.get("view") ?? "") ? params.get("view")! : "japan";
  const change = (key: string,value: string) => { const next = new URLSearchParams(params); next.set(key,value); setParams(next); };
  const latest = manifest.seasons.find(item => item.season === selectedYear);
  const index = useHistoricalDirectory();
  const results = useStatic<Schedule>(latest ? `schedule/${latest.season}/${latest.lastDate}.json` : null);
  const records = useStatic<{ counting: string; records: { metric: string; role: string; classification?: string; rows: { playerId: string; name: string; value: number; rank: number }[] }[] }>(latest && view === "league" ? `records/${latest.season}.json` : null);
  if (!latest) return <div className="screen"><PageHeading eyebrow="MLB" title="未収録シーズン" /><DataState kind="unsupported" title={selectedYear === 2026 ? "2026年の試合結果・選手成績は未対応" : "このシーズンは未収録です"} action="収録済みのシーズンへ" to="/MLB/home" /></div>;
  const japan = (index.value?.players ?? []).filter(p => isVerifiedJapanPlayer(p.id) && p.seasons.includes(latest.season))
    .sort((a,b) => Number(b.id === "mlb:player:e70b8d12-aa41-50c0-9c1b-d468d451355f") - Number(a.id === "mlb:player:e70b8d12-aa41-50c0-9c1b-d468d451355f") || a.name.localeCompare(b.name,"ja"));
  const saved = (index.value?.players ?? []).filter(p => favorites.some(f => f.league === "MLB" && f.kind === "player" && f.entityId === p.id));
  const leaders = records.value?.counting === "ready" ? records.value.records.find(record => record.role === "batting" && record.metric === "HR" && record.classification !== "rate")?.rows.slice(0,3) : undefined;
  const players = view === "follow" ? saved : japan;
  return <div className="screen home-screen home-hub"><CompetitionHeader league="MLB" context="過去の記録"><label className="competition-season"><span className="sr-only">シーズン</span><select value={latest.season} onChange={e=>change("season",e.target.value)}>{manifest.seasons.map(s=><option key={s.season} value={s.season}>{s.season}年</option>)}</select></label></CompetitionHeader>
    <HomeModeNav active={view} onChange={v => change("view",v)} modes={[{id:"japan",label:"日本人選手"},{id:"follow",label:"フォロー"},{id:"league",label:"リーグ"}]} />
    {view === "japan" && players[0] && <section className="home-player-lead" aria-label={`${latest.season}年の日本人選手`}><MlbFollowPlayer featured key={`${players[0].id}:${latest.season}`} player={players[0]} season={latest.season} favorites={favorites} toggle={toggle} saving={saving} /></section>}
    {view === "japan" && results.value && <section className="home-section home-score-sample"><SectionHeader title={`${latest.lastDate.slice(5)}の結果`} action="全試合" to={`/MLB/schedule?season=${latest.season}&date=${latest.lastDate}`} /><div className="scoreboard-list">{results.value.games.slice(0,2).map(g=><ScoreboardRow key={g.id} to={`/MLB/games/${encodeURIComponent(g.id)}`} away={teamName(manifest,g.awayTeamId)} home={teamName(manifest,g.homeTeamId)} awayId={g.awayTeamId} homeId={g.homeTeamId} awayScore={g.awayRuns} homeScore={g.homeRuns} status="試合終了" partial={!g.complete}/>)}</div></section>}
    <nav className="home-context-links" aria-label="選択シーズンの試合とHOT"><Link to={`/MLB/schedule?season=${latest.season}&date=${latest.lastDate}`}><strong>試合結果</strong><small>{latest.lastDate} · {results.value?.games.length ?? "—"}試合</small></Link><Link to={`/MLB/form?season=${latest.season}&asOfDate=${latest.lastDate}`}><strong>HOT <span aria-hidden="true">↗</span></strong><small>{latest.lastDate}時点</small></Link></nav>
    {view === "follow" ? <MlbPersonalDashboard directory={index} manifest={manifest} season={latest.season} favorites={favorites} toggle={toggle} saving={saving} /> : view !== "league" ? <section className="follow-board"><h2 className="sr-only">日本人選手</h2>{index.status !== "ready" ? <Status state={index} /> : players.length ? players.slice(1,4).map(p => <MlbFollowPlayer key={`${p.id}:${latest.season}`} player={p} season={latest.season} favorites={favorites} toggle={toggle} saving={saving} />) : <DataState kind="no-data" title={view === "follow" ? "お気に入りの選手をここに" : "この年の日本人選手は未収録"} action="選手を探す" to={`/MLB/search?season=${latest.season}`} />}<Link className="section-action follow-board-more" to={`/MLB/search?focus=japan&season=${latest.season}`}>すべての日本人選手 →</Link></section> : <><section className="home-section"><SectionHeader title="試合結果" action="日程・結果" to={`/MLB/schedule?season=${latest.season}&date=${latest.lastDate}`} />{results.status === "ready" ? <div className="scoreboard-list">{results.value!.games.map(game => <ScoreboardRow key={game.id} to={`/MLB/games/${encodeURIComponent(game.id)}`} away={teamName(manifest,game.awayTeamId)} home={teamName(manifest,game.homeTeamId)} awayId={game.awayTeamId} homeId={game.homeTeamId} awayScore={game.awayRuns} homeScore={game.homeRuns} date={latest.lastDate.slice(5).replace("-","/")} status="試合終了" gameNumber={game.number} partial={!game.complete} />)}</div> : <Status state={results} />}</section><section className="home-section"><SectionHeader title="本塁打" action="個人成績" to={`/MLB/records?season=${latest.season}`} />{leaders ? <ol className="row-list leaderboard">{leaders.map(player => <li key={player.playerId}><Link to={`/MLB/players/${encodeURIComponent(player.playerId)}?season=${latest.season}`}><strong className="rank-number">{player.rank}</strong><span className="rank-person"><strong>{player.name}</strong></span><strong className="rank-value">{player.value}</strong></Link></li>)}</ol> : <DataState kind="unsupported" title="集計を確認中" />}</section></>}
    {view !== "follow" && favorites.some(f => f.league === "MLB" && f.kind === "team") && <MlbPersonalDashboard directory={index} manifest={manifest} season={latest.season} compact favorites={favorites} toggle={toggle} saving={saving} />}
    {hasHistoricalPostseason(postseason, latest.season) && <div className="hub-links"><Link to={`/MLB/postseason?season=${latest.season}`}>Postseason <span>→</span></Link></div>}
    <Link className="section-action" to={`/MLB/weekly?season=${latest.season}`}>週間レポート · 試合とHOTを振り返る →</Link>
    <HomeDiscover league="MLB" year={latest.season} date={latest.lastDate} showHot={false} />
    <details className="home-tools"><summary>月間候補・変化・その他の機能</summary><div className="hub-links"><Link to={`/MLB/form?season=${latest.season}&asOfDate=${latest.lastDate}&mode=monthly`}>月間MVP候補 →</Link><Link to={`/MLB/form?season=${latest.season}&asOfDate=${latest.lastDate}&mode=change`}>上昇・下降 →</Link></div><ExplorerLinks league="MLB" scope={`?season=${latest.season}`} /></details>
    <p className="inline-note availability-note">過去記録 {manifest.seasons[0]?.season}–{manifest.seasons.at(-1)?.season} · 2026年の試合結果・選手成績は未対応</p></div>;
}
export function MlbHistoricalSearch({ manifest, favorites, toggle, saving }: { manifest: Manifest; favorites: Favorite[]; toggle: (target: FavoriteTarget) => void; saving: boolean }) {
  const competition = useHistoricalCompetition();
  const result = useHistoricalDirectory();
  const [params,setParams] = useSearchParams();
  const query = params.get("q") ?? "", focus = params.get("focus") === "japan";
  const selectedSeason = params.get("season") ?? "all", team = params.get("team") ?? "";
  const update = (key: string,value: string) => { const next = new URLSearchParams(params); if(value) next.set(key,value); else next.delete(key); setParams(next,{replace:true}); };
  const searchRoles=useSeasonDisplayRoles(manifest.seasons.some(s=>s.season===Number(selectedSeason))?Number(selectedSeason):null);
  const searchRole=params.get("role")??"all";
  const [limit,setLimit] = useState(80);
  const rows = useMemo(() => (result.value?.players ?? []).filter(p => (selectedSeason === "all" || p.seasons.includes(Number(selectedSeason))) && (!team || p.teamIds.includes(team)) && (!focus || isVerifiedJapanPlayer(p.id)) && matchesMlbPlayerName(p.id,p.name,query) && (searchRole!=="pitching"||selectedSeason==="all"||!searchRoles.value||searchRoles.roles.get(p.id)==="pitcher"||searchRoles.pitchers.has(p.id)) && (searchRole!=="batting"||includesBattingRole(searchRoles.roles.get(p.id),battingView(params)))),[result.value,selectedSeason,team,focus,query,searchRole,searchRoles.value,searchRoles.roles,searchRoles.pitchers,params]);
  return <div className="screen"><PageHeading eyebrow={`MLB · ${manifest.seasons[0]?.season}–${manifest.seasons.at(-1)?.season}`} title="選手" />
    <DiscoveryNavigation league="MLB" />
    <div className="segmented" role="group" aria-label="選手の絞り込み"><button aria-pressed={!focus} onClick={() => { update("focus","");setLimit(80); }}>すべての選手</button><button aria-pressed={focus} onClick={() => { update("focus","japan");setLimit(80); }}><span className="japan-dot" />日本人選手</button></div>
    <label className="search-field"><Search size={19} aria-hidden="true" /><span className="sr-only">選手名を検索</span><input type="search" placeholder="選手名を入力" value={query} onChange={e => { update("q",e.target.value);setLimit(80); }} /></label>
    <details className="search-filters"><summary><span>{selectedSeason === "all" ? "収録期間すべて" : `${selectedSeason}年`}{team && ` · ${manifest.teams.find(t=>t.id===team)?.name ?? "球団未確認"}`}{searchRole !== "all" && ` · ${searchRole === "pitching" ? "投球" : "打撃"}`}{searchRole === "batting" && battingView(params) !== "standard" && ` · ${battingView(params) === "pitchers" ? "投手の打撃" : "全選手"}`}</span><strong>絞り込み</strong></summary>
    <div className="mlb-controls"><label>シーズン<select value={selectedSeason} onChange={e => { update("season",e.target.value);setLimit(80); }}><option value="all">収録期間すべて</option>{manifest.seasons.map(s => <option key={s.season} value={s.season}>{s.season}年</option>)}</select></label><label>所属した球団<select value={team} onChange={e => { update("team",e.target.value);setLimit(80); }}><option value="">すべての球団</option>{manifest.teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label></div>
    <div className="mlb-controls"><label>記録の種類<select value={searchRole} onChange={e=>update("role",e.target.value)}><option value="all">全選手</option><option value="batting">打撃</option><option value="pitching">投球</option></select></label>{searchRole==="batting"&&<BattingViewControl />}</div>{searchRole!=="all"&&selectedSeason==="all"&&<p className="inline-note">役割による絞り込みはシーズンを選択すると利用できます。</p>}
    </details>
    <div className="list-heading"><strong>{focus ? "確認済みの日本人選手" : "選手一覧"}</strong><span>{rows.length}人</span></div>
    {result.status !== "ready" ? <Status state={result} /> : !rows.length ? <DataState kind="no-data" title="一致する選手がいません" detail="名前や絞り込み条件を変えてみてください。" /> : <div className="row-list">{rows.slice(0,limit).map(p => <div className="mlb-player-row search-player-row" key={p.id}><Link to={`/MLB/players/${encodeURIComponent(p.id)}?${selectedSeason === "all" ? "" : `season=${Number(selectedSeason)}`}${competition === "postseason" || p.postseasonOnly ? "&competition=postseason" : ""}`}><span><strong>{p.name}</strong><small>{historicalPositions(p.positions) || "守備位置未登録"} · {collectedSeasonsLabel(p.seasons)}{p.postseasonOnly && " · Postseason"}</small></span></Link><PlayerListTools name={p.name}><Link className="compare-add" aria-label={`${p.name}を比較に追加`} to={`/MLB/compare?players=${encodeURIComponent(p.id)}${selectedSeason === "all" ? "" : `&season=${selectedSeason}`}${competition === "postseason" || p.postseasonOnly ? "&competition=postseason" : ""}`}>比較</Link><CollectionButton league="MLB" playerId={p.id} name={p.name} /></PlayerListTools><FavoriteButton active={favorites.some(f => f.league === "MLB" && f.kind === "player" && f.entityId === p.id)} saving={saving} label={p.name} onClick={() => toggle({league:"MLB",kind:"player",entityId:p.id})} /></div>)}</div>}
    {rows.length > limit && <button className="button button--secondary" onClick={() => setLimit(n => n+80)}>さらに80人を表示</button>}
    {focus && <p className="inline-note">国籍情報と選手IDを照合・確認できた選手を表示しています。未確認の選手は「すべての選手」から探せます。</p>}
  </div>;
}
export function MlbHistoricalSchedule({ manifest, ...actions }: { manifest: Manifest } & Partial<FavoriteActions>) {
  const competition = useHistoricalCompetition();
  const scopeQuery = competition === "postseason" ? "&competition=postseason" : "";
  const [params, setParams] = useSearchParams();
  const season = Number(params.get("season") ?? 2025);
  const supportedSeason = manifest.seasons.some(item => item.season === season);
  const selected = manifest.seasons.find(item => item.season === season) ?? manifest.seasons.at(-1)!;
  const date = params.get("date") ?? selected.lastDate;
  const validDate = supportedSeason && /^\d{4}-\d{2}-\d{2}$/.test(date) && date.startsWith(`${selected.season}-`);
  const result = useStatic<Schedule>(validDate ? `schedule/${selected.season}/${date}.json` : null);
  const navigate = (next: string) => setParams({ season: String(next.slice(0, 4)), date: next, ...(competition === "postseason" ? { competition } : {}) });
  if (!supportedSeason) return <div className="screen"><PageHeading eyebrow="MLB" title="日程・結果" />
    <DataState kind="unsupported" title={season === 2026 ? "2026年の試合結果・選手成績は未対応" : "このシーズンは未収録です"}
      action="過去の記録を見る" to="/MLB/schedule?season=2025" /></div>;
  return <div className="screen"><PageHeading eyebrow="MLB / 過去記録" title="日程・結果" />
    <div className="schedule-season"><label>シーズン<select value={selected.season} onChange={e => { const next = manifest.seasons.find(s => s.season === Number(e.target.value))!; navigate(next.lastDate); }}>{manifest.seasons.map(s => <option key={s.season}>{s.season}</option>)}</select></label><span>{competition === "postseason" ? "ポストシーズン" : "レギュラーシーズン"}</span></div>
    {validDate && <DateRibbon date={date} min={selected.firstDate} max={selected.lastDate} onChange={navigate} />}
    {!validDate ? <DataState kind="no-data" title="対象期間外の日付です" /> : result.status === "missing" ?
      <DataState kind="no-data" title="この日に収録された公式戦はありません" detail="現在シーズンの試合有無を示すものではありません。" /> :
      result.status !== "ready" ? <Status state={result} /> : <div className="scoreboard-list">
        {result.value!.games.map(game => <ScoreboardRow key={game.id} to={`/MLB/games/${encodeURIComponent(game.id)}${scopeQuery ? `?season=${selected.season}&competition=postseason` : ""}`}
          away={teamName(manifest, game.awayTeamId)} home={teamName(manifest, game.homeTeamId)} awayId={game.awayTeamId} homeId={game.homeTeamId} awayScore={game.awayRuns} homeScore={game.homeRuns}
          status="試合終了" gameNumber={game.number} partial={!game.complete} />)}</div>}
    {actions.toggle && result.value && <details className="daily-team-actions"><summary>この日の球団をフォロー</summary><div className="row-list">{[...new Set(result.value.games.flatMap(g => [g.homeTeamId, g.awayTeamId]))].map(id => <div className="surface-favorite" key={id}><Link className="player-row" to={`/MLB/teams/${encodeURIComponent(id)}?season=${selected.season}${scopeQuery}`}>{teamName(manifest, id)}</Link><TeamFavorite league="MLB" teamId={id} name={teamName(manifest, id)} favorites={actions.favorites ?? []} toggle={actions.toggle!} saving={actions.saving ?? false} /></div>)}</div></details>}
    <p className="inline-note">出典: Retrosheet · <Link to="/MLB/sources">データ提供元</Link></p>
  </div>;
}
export function MlbHistoricalGame({ manifest, ...actions }: { manifest: Manifest } & Partial<FavoriteActions>) {
  const competition = useHistoricalCompetition(), scopeQuery = competition === "postseason" ? "&competition=postseason" : "";
  const { gameId } = useParams();
  const [boxParams,setBoxParams] = useSearchParams();
  const result = useStatic<Detail>(gameId && canonicalGameId.test(gameId) ? `games/${gameId.replaceAll(":", "_")}.json` : null);
  if (!gameId || !canonicalGameId.test(gameId)) return <div className="screen"><PageHeading eyebrow="MLB / 過去記録" title="試合詳細" />
    <DataState kind="no-data" title="試合が見つかりません" /></div>;
  if (result.status !== "ready") return <div className="screen"><PageHeading eyebrow="MLB / 過去記録" title="試合詳細" />
    <Status state={result} missing="試合が見つかりません" /></div>;
  const game = result.value!.game;
  const renderTeam = (teamId: string, label: string) => {
    const batting = game.batting.filter(row => row.teamId === teamId)
      .sort((a, b) => (a.battingOrder ?? 99) - (b.battingOrder ?? 99) ||
        (a.appearanceOrder ?? 99) - (b.appearanceOrder ?? 99));
    const pitching = game.pitching.filter(row => row.teamId === teamId)
      .sort((a, b) => (a.appearanceOrder ?? 99) - (b.appearanceOrder ?? 99));
    return <section className="mlb-box-team" key={teamId} aria-label={`${label} ${teamName(manifest, teamId)}`}>
      <h3 className="box-team-name">{label} · {teamName(manifest, teamId)}</h3><h3>打撃</h3>
      <div className="mlb-stat-scroll box-primary" tabIndex={0} role="region" aria-label={`${teamName(manifest, teamId)}の打撃成績`}><StatTable><thead><tr><th>選手</th><th><MetricLabel metric="PA" /></th><th><MetricLabel metric="AB" /></th><th>H</th><th>HR</th><th>RBI</th></tr></thead>
        <tbody>{batting.map(row => <tr key={row.playerId}><th scope="row"><Link to={`/MLB/players/${encodeURIComponent(row.playerId)}?season=${game.season}${scopeQuery}`}>{row.name ?? "選手"}</Link>
            <small>{row.battingOrder == null ? "打順未確認" : `${row.battingOrder}番`}{row.starter === false && " · 途中出場"}</small></th>
          <td>{format(row.pa)}</td><td>{format(row.ab)}</td><td>{format(row.hits)}</td>
          <td>{format(row.homeRuns)}</td><td>{format(row.rbi)}</td></tr>)}</tbody></StatTable></div>
      <details><summary>打撃の詳細項目</summary><div className="mlb-stat-scroll" tabIndex={0} role="region" aria-label={`${teamName(manifest, teamId)}の打撃詳細`}><StatTable>
        <thead><tr><th>選手</th><th>R</th><th>2B</th><th>3B</th><th>BB</th><th>HBP</th><th>SH</th><th>SF</th><th>SO</th><th>SB</th><th>CS</th></tr></thead>
        <tbody>{batting.map(row => <tr key={row.playerId}><th scope="row">{row.name}</th>
          {[row.runs, row.doubles, row.triples, row.bb, row.hbp, row.sh, row.sf, row.so, row.sb, row.cs]
            .map((item, index) => <td key={index}>{format(item)}</td>)}</tr>)}</tbody></StatTable></div></details>
      <h3>投球</h3><div className="mlb-stat-scroll box-primary" tabIndex={0} role="region" aria-label={`${teamName(manifest, teamId)}の投球成績`}><StatTable><thead><tr>
        <th>選手</th><th><MetricLabel metric="IP" /></th><th>H</th><th>SO</th><th>R</th><th>ER</th></tr></thead>
        <tbody>{pitching.map(row => <tr key={row.playerId}><th scope="row"><Link to={`/MLB/players/${encodeURIComponent(row.playerId)}?season=${game.season}${scopeQuery}`}>{row.name ?? "選手"}</Link><small>{row.role === "starter" ? "先発" : row.role === "reliever" ? "救援" : "役割未確認"}</small></th>
          <td>{row.outsRecorded === null ? "—" : `${Math.floor(row.outsRecorded / 3)}.${row.outsRecorded % 3}`}</td>
          {[row.hits, row.so, row.runs, row.er].map((item, index) => <td key={index}>{format(item)}</td>)}</tr>)}</tbody></StatTable></div>
      <details><summary>投球の詳細項目</summary><div className="mlb-stat-scroll" tabIndex={0} role="region" aria-label={`${teamName(manifest, teamId)}の投球詳細`}><StatTable>
        <thead><tr><th>選手</th><th><MetricLabel metric="BF" /></th><th>HR</th><th>BB</th><th>HBP</th><th>W</th><th>L</th><th>SV</th><th>HLD</th><th>球数</th></tr></thead>
        <tbody>{pitching.map(row => <tr key={row.playerId}><th scope="row">{row.name}</th>
          {[row.bf, row.homeRuns, row.bb, row.hbp, row.win === null ? null : Number(row.win), row.loss === null ? null : Number(row.loss),
            row.save === null ? null : Number(row.save), row.hold, row.pitchCount]
            .map((item, index) => <td key={index}>{format(item)}</td>)}</tr>)}</tbody></StatTable></div></details>
    </section>;
  };
  return <div className="screen game-detail"><GameHeading title={`${game.date} 試合結果`} date={game.date} context={`MLB · 過去の記録 · ${competition === "postseason" ? "ポストシーズン" : "公式戦"}`} backTo={`/MLB/schedule?season=${game.season}&date=${game.date}${scopeQuery}`} />
    <ScoreHero away={teamName(manifest,game.awayTeamId)} home={teamName(manifest,game.homeTeamId)} awayId={game.awayTeamId} homeId={game.homeTeamId} awayScore={game.awayRuns} homeScore={game.homeRuns} status="試合終了" />
    <GameMvp input={{league:"MLB",gameId:game.id,date:game.date,competition,final:true,complete:game.validationIssues.length===0,teamIds:[game.awayTeamId,game.homeTeamId],batting:game.batting,pitching:game.pitching}} playerScope={`?season=${game.season}${scopeQuery}`} />
    <ContextScoreboard gameId={game.id} league="MLB" date={game.date} competition={competition} away={{id:game.awayTeamId,name:teamName(manifest,game.awayTeamId),runs:game.awayRuns}} home={{id:game.homeTeamId,name:teamName(manifest,game.homeTeamId),runs:game.homeRuns}}/>
    <GameJumpNav />
    <GameRecap league="MLB" batting={game.batting.map(p => ({ ...p, name: p.name ?? "選手" }))} pitching={game.pitching.map(p => ({ ...p, name: p.name ?? "選手", outs: p.outsRecorded }))} complete={game.validationIssues.length === 0} scope={`?season=${game.season}${scopeQuery}`} favorites={actions.favorites ?? []} />
    {actions.toggle && <details className="game-team-disclosure"><summary>球団情報・フォロー</summary><GameTeamLinks league="MLB" teams={[game.awayTeamId, game.homeTeamId].map(id => ({ id, name: teamName(manifest, id) }))} scope={`?season=${game.season}${scopeQuery}`} favorites={actions.favorites ?? []} toggle={actions.toggle} saving={actions.saving ?? false} /></details>}
    {competition === "postseason" && <PostseasonGameContext season={game.season} gameId={game.id} names={id => teamName(manifest, id)} />}
    <GameBoxScore away={{name:teamName(manifest,game.awayTeamId),content:renderTeam(game.awayTeamId,"ビジター")}} home={{name:teamName(manifest,game.homeTeamId),content:renderTeam(game.homeTeamId,"ホーム")}} selectedSide={boxParams.get("boxSide")==="home"?"home":"away"} onSideChange={side=>{const next=new URLSearchParams(boxParams);next.set("boxSide",side);setBoxParams(next,{preventScrollReset:true});}} />
    <Link to={`/MLB/schedule?season=${game.season}&date=${game.date}${scopeQuery}`}>日程・結果へ戻る</Link></div>;
}

const metric = (metrics: Record<string, { value: number | null }> | null | undefined, key: string,
  digits = 0) => metrics?.[key]?.value === null || metrics?.[key]?.value === undefined ? "—" :
    Number(metrics[key]!.value).toFixed(digits);
export function HistoricalMetrics({ metrics, pitching = false }: { metrics: Record<string,{value:number|null}>; pitching?: boolean }) {
  const keys = pitching ? ["ERA","K9","outsRecorded","SO","appearances","GS"] : ["OPS","AVG","HR","RBI","PA","H"];
  return <div className="metric-grid metric-primary-grid">{keys.map(key => <div className="metric-tile" key={key}><span className="metric-tile__label"><MetricLabel metric={key} label={({outsRecorded:"IP",appearances:"登板",K9:"K/9",PA:"打席",H:"安打",SO:"奪三振",HR:"HR",RBI:"打点"} as Record<string,string>)[key] ?? key} /></span><strong className="metric-tile__value">{key === "outsRecorded" ? metrics[key]?.value == null ? "—" : `${Math.floor(metrics[key]!.value! / 3)}.${metrics[key]!.value! % 3}` : metric(metrics,key,["OPS","AVG"].includes(key) ? 3 : ["ERA","K9"].includes(key) ? 2 : 0)}</strong></div>)}</div>;
}
function MetricDetails({ title, metrics: inputMetrics, pitching = false }: {
  title: string; metrics: Record<string, { value: number | null }> | null | undefined; pitching?: boolean;
}) {
  const metrics = mlbProductMetrics(inputMetrics as ExplorerValues | null, pitching ? "pitching" : "batting");
  if (!metrics) return null;
  const keys = pitching ? ["appearances", "GS", "outsRecorded", "BF", "H", "HR", "BB", "SO", "R", "ER", "W", "L", "SV", "ERA", "K9", "WHIP", "BB9", "K%", "BB%"] :
    ["G", "PA", "AB", "R", "H", "2B", "3B", "HR", "RBI", "BB", "HBP", "SH", "SF", "SO", "SB", "CS", "AVG", "OBP", "SLG", "OPS", "K%", "BB%"];
  return <details className="mlb-metric-details"><summary>{title}</summary><dl>{keys.map(key =>
    <div key={key} style={{ display: "contents" }}><dt><MetricLabel metric={key} label={key === "appearances" ? "登板" : key === "outsRecorded" ? "IP" : key === "K9" ? "K/9" : key === "BB9" ? "BB/9" : key} /></dt>
      <dd>{key === "outsRecorded" ? metrics[key]?.value == null ? "—" : `${Math.floor(metrics[key]!.value! / 3)}.${metrics[key]!.value! % 3}` :
        metric(metrics, key, ["AVG", "OBP", "SLG", "OPS"].includes(key) ? 3 : ["ERA", "K9", "WHIP", "BB9"].includes(key) ? 2 : ["K%","BB%"].includes(key) ? 1 : 0)}</dd></div>)}</dl>
    </details>;
}
export function MlbHistoricalPlayer({ manifest, favorites, toggle, saving }: {
  manifest: Manifest; favorites: Favorite[]; toggle: (target: FavoriteTarget) => void; saving: boolean;
}) {
  const competition = useHistoricalCompetition(), scopeQuery = competition === "postseason" ? "&competition=postseason" : "";
  const { playerId, section } = useParams();
  const [params,setParams] = useSearchParams();
  const result = useStatic<Profile>(playerId && canonicalPlayerId.test(playerId) ? `players/${playerId.replaceAll(":", "_")}.json` : null);
  const season = params.has("season") ? Number(params.get("season")) : null;
  const chronologySeason = season ?? result.value?.player.seasons.at(-1);
  const displayRoles = useSeasonDisplayRoles(chronologySeason??null,params.get("asOfDate")??undefined);
  const chronology = useStatic<HistoricalChronology>(section === "trends" && chronologySeason ? `chronology/${chronologySeason}.json` : null);
  const period: 7 | 14 | 30 = params.get("period")==="7"?7:params.get("period")==="14"?14:30;
  const setPeriod = (value: 7 | 14 | 30) => { const next = new URLSearchParams(params);next.set("period",String(value));setParams(next); };
  const [split, setSplit] = useState<"total" | "home" | "away" | "opponent" | "order" | "batter-starter" | "batter-substitute" | "pitcher-starter" | "pitcher-reliever">("total");
  const [opponent, setOpponent] = useState("");
  const [battingOrder, setBattingOrder] = useState(1);
  const asOf = params.get("asOfDate") ?? params.get("date");
  const context = (key: string, value: string) => { const next = new URLSearchParams(params); next.set(key,value); if(key === "season") { next.delete("date");next.delete("asOfDate"); } setParams(next); };
  // Scope can lack this player's profile. Keep recovery controls independent
  // of profile readiness instead of stranding the user in the missing scope.
  const fallbackYear = season ?? manifest.seasons.at(-1)?.season;
  const fallbackContext = fallbackYear === undefined ? null : <PlayerContextBar backTo={historicalSearchPath(`?season=${fallbackYear}${scopeQuery}`)}><label><span className="sr-only">シーズン</span><select value={fallbackYear} onChange={e => context("season",e.target.value)}>{!manifest.seasons.some(s=>s.season===fallbackYear) && <option value={fallbackYear}>{fallbackYear}年 · 未収録</option>}{manifest.seasons.map(s=><option key={s.season} value={s.season}>{s.season}年</option>)}</select></label><CompetitionSelect season={fallbackYear} /></PlayerContextBar>;
  if (!playerId || !canonicalPlayerId.test(playerId)) return <div className="screen">{fallbackContext}<PageHeading eyebrow="MLB / 過去記録" title="選手" />
    <DataState kind="no-data" title="選手が見つかりません" /></div>;
  if (result.status !== "ready") return <div className="screen">{fallbackContext}<PageHeading eyebrow="MLB / 過去記録" title="選手" />
    <Status state={result} missing="選手が見つかりません" /></div>;
  const profile = result.value!;
  const player = profile.player;
  if (season !== null && !player.seasons.includes(season)) return <div className="screen">{fallbackContext}<PageHeading eyebrow="MLB · HISTORICAL" title={player.name} /><DataState kind="unsupported" title={season === 2026 ? "2026年の試合結果・選手成績は未対応" : "この選手の指定シーズンは未収録です"} action="収録済みの成績を見る" to={`/MLB/players/${encodeURIComponent(player.id)}`} /></div>;
  const selected = season ?? player.seasons.at(-1)!;
  const games = profile.batting.filter(row => row.season === selected);
  const pitches = profile.pitching.filter(row => row.season === selected);
  const opponents = [...new Set([...games, ...pitches].map(row => row.opponentTeamId))].sort();
  const orders = [...new Set(games.map(row => row.battingOrder).filter((value): value is number => value !== null))].sort((a, b) => a - b);
  const activeOpponent = opponents.includes(opponent) ? opponent : opponents[0];
  const activeOrder = orders.includes(battingOrder) ? battingOrder : orders[0];
  const effectiveSplit = section === "analysis" ? split : "total";
  const filteredBatting = games.filter(row => effectiveSplit === "total" || effectiveSplit === "home" && row.home ||
    effectiveSplit === "away" && !row.home || effectiveSplit === "opponent" && row.opponentTeamId === activeOpponent ||
    effectiveSplit === "order" && row.battingOrder === activeOrder ||
    effectiveSplit === "batter-starter" && row.starter === true ||
    effectiveSplit === "batter-substitute" && row.starter === false);
  const filteredPitching = pitches.filter(row => effectiveSplit === "total" || effectiveSplit === "home" && row.home ||
    effectiveSplit === "away" && !row.home || effectiveSplit === "opponent" && row.opponentTeamId === activeOpponent ||
    effectiveSplit === "pitcher-starter" && row.role === "starter" ||
    effectiveSplit === "pitcher-reliever" && row.role === "reliever");
  const lastDate = manifest.seasons.find(item => item.season === selected)?.lastDate ?? `${selected}-12-31`;
  const firstDate = manifest.seasons.find(item => item.season === selected)?.firstDate ?? `${selected}-01-01`;
  const selectedAsOf = asOf && asOf >= firstDate && asOf <= lastDate ? asOf : lastDate;
  const { from, to } = dateWindow(selectedAsOf, period);
  const splitOptions = (["total", "home", "away", "opponent", "order", "batter-starter", "batter-substitute", "pitcher-starter", "pitcher-reliever"] as const)
    .filter(value => games.length || !["order", "batter-starter", "batter-substitute"].includes(value))
    .filter(value => pitches.length || !["pitcher-starter", "pitcher-reliever"].includes(value));
  const batting = battingAggregate(player.id, filteredBatting, from, to);
  const pitching = pitchingAggregate(player.id, filteredPitching, from, to);
  const seasonTotals = profile.seasonTotals[String(selected)];
  const log = [...new Map([...games, ...pitches].map(row => [row.gameId, row])).values()]
    .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30);
  const base = `/MLB/players/${encodeURIComponent(player.id)}`;
  if (section && !["stats","analysis","game-log","more","trends"].includes(section)) return <Navigate to={`${base}${section === "advanced" ? "/analysis" : ""}?season=${selected}${asOf ? `&asOfDate=${selectedAsOf}` : ""}${scopeQuery}`} replace />;
  return <div className="screen player-screen"><PlayerContextBar backTo={historicalSearchPath(`?season=${selected}${scopeQuery}`)} tools={<><Link to={`/MLB/compare?players=${encodeURIComponent(player.id)}&season=${selected}${scopeQuery}`}>比較に追加</Link><Link to={`${base}/trends?season=${selected}${scopeQuery}`} aria-current={section === "trends" ? "page" : undefined}>推移・連続記録</Link><Link to={`/MLB/season-compare?kind=player&entity=${encodeURIComponent(player.id)}${scopeQuery}`}>年度比較・前年差</Link><Link to={`/MLB/history?player=${encodeURIComponent(player.id)}&season=${selected}${scopeQuery}`}>年度別履歴</Link><Link to={`/MLB/matchup?${pitches.length && !games.length ? "pitcher" : "batter"}=${encodeURIComponent(player.id)}&season=${selected}${scopeQuery}`}>MATCHUP</Link><Link to={`/MLB/form?season=${selected}&asOfDate=${selectedAsOf}&period=${period}${scopeQuery}`}>HOT・月間候補</Link><Link to={`/MLB/teams?season=${selected}${scopeQuery}`}>球団を見る</Link><CollectionButton league="MLB" playerId={player.id} name={player.name} /></>}><label><span className="sr-only">シーズン</span><select value={selected} onChange={e => context("season",e.target.value)}>{player.seasons.map(s => <option key={s} value={s}>{s}年</option>)}</select></label><CompetitionSelect season={selected} /></PlayerContextBar><PlayerIdentity visual={<LicensedPlayerPhoto playerId={player.id} season={selected} />} name={player.name} context={`${selected} MLB · ${competition === "postseason" ? "ポストシーズン" : "公式戦"}`} detail={`${[...new Set([...games,...pitches].map(r => r.teamId))].map(id => teamName(manifest,id)).join(" / ") || "所属未確認"} · ${({dh:"指名打者",pitcher:"投手",fielder:"野手",unknown:"役割未確認"})[displayRoles.roles.get(player.id) ?? "unknown"]}`} favorite={<FavoriteButton active={favorites.some(f => f.league === "MLB" && f.entityId === player.id)} saving={saving} label={player.name} onClick={() => toggle({league:"MLB",kind:"player",entityId:player.id})} />} />
    <PlayerHonors league="MLB" playerId={player.id}/>
    <PlayerTabs base={base} section={section} search={`?season=${selected}${asOf ? `&asOfDate=${selectedAsOf}` : ""}${scopeQuery}${params.has("period")?`&period=${period}`:""}`} />
    {!section && <>{seasonTotals?.batting && displayRoles.roles.get(player.id) !== "pitcher" && <HeadlineStats title={`${selected} 打撃`} stats={["OPS","HR","AVG"].map(k => ({metric:k,value:metric(seasonTotals.batting,k,k === "HR" ? 0 : 3)}))} />}{seasonTotals?.pitching && <HeadlineStats title={`${selected} 投球`} stats={[{metric:"ERA",value:metric(seasonTotals.pitching,"ERA",2)},{metric:"outsRecorded",label:"投球回",value:seasonTotals.pitching.outsRecorded?.value == null ? "—" : `${Math.floor(seasonTotals.pitching.outsRecorded.value/3)}.${seasonTotals.pitching.outsRecorded.value%3}`},{metric:"SO",label:"奪三振",value:metric(seasonTotals.pitching,"SO")}]} />}</>}
    {!section && <PlayerQuickActions compareTo={`/MLB/compare?players=${encodeURIComponent(player.id)}&season=${selected}${scopeQuery}`} trendsTo={`${base}/trends?season=${selected}${scopeQuery}`} historyTo={`/MLB/history?player=${encodeURIComponent(player.id)}&season=${selected}${scopeQuery}`} />}
    {section === "trends" && <PlayerTrends key={`${player.id}:${selected}:${competition}:${selectedAsOf}`} scope={`${selected}年 · ${competition === "postseason" ? "Postseason" : "公式戦"} · ${selectedAsOf}までの出場記録`} coverageComplete={manifest.seasons.find(s => s.season === selected)?.coverage === "complete"}
      batting={games.filter(r => r.date <= selectedAsOf).map(r => ({ ...r, gameNumber: chronology.value?.games.find(g => g.gameId === r.gameId && g.date === r.date)?.number ?? null, walks: r.bb, sacrificeFlies: r.sf }))}
      pitching={pitches.filter(r => r.date <= selectedAsOf).map(r => ({ ...r, gameNumber: chronology.value?.games.find(g => g.gameId === r.gameId && g.date === r.date)?.number ?? null, earnedRuns: r.er, strikeouts: r.so }))} />}
    {section === "stats" && <>
    <section className="surface-card"><h2>{selected} {competition === "postseason" ? "Postseason" : "シーズン成績"}</h2>
      {seasonTotals?.batting && (displayRoles.roles.get(player.id)==="pitcher"?<details className="advanced-disclosure"><summary>投手の打撃成績</summary><HistoricalMetrics metrics={seasonTotals.batting} /></details>:<><h3 className="stat-role-label">打撃</h3><HistoricalMetrics metrics={seasonTotals.batting} /></>)}
      {seasonTotals?.pitching && <><h3 className="stat-role-label">投球</h3><HistoricalMetrics metrics={seasonTotals.pitching} pitching /></>}
      <MetricDetails title="シーズン打撃成績の詳細" metrics={seasonTotals?.batting} />
      <MetricDetails title="シーズン投球成績の詳細" metrics={seasonTotals?.pitching} pitching />
    </section>
</>}
    {section === "stats" && <>
    <section className="surface-card"><h2>収録期間合計</h2><p>{profile.collectedRange}。MLB通算を意味しません。</p>
      {profile.collectedRangeTotals.batting && <p>打撃: {metric(profile.collectedRangeTotals.batting, "G")}試合 · {metric(profile.collectedRangeTotals.batting, "H")}安打 · {metric(profile.collectedRangeTotals.batting, "HR")}本塁打</p>}
      {profile.collectedRangeTotals.pitching && <p>投球: {metric(profile.collectedRangeTotals.pitching, "appearances")}登板 · {metric(profile.collectedRangeTotals.pitching, "SO")}奪三振</p>}
      <MetricDetails title="収録期間の打撃詳細" metrics={profile.collectedRangeTotals.batting} />
      <MetricDetails title="収録期間の投球詳細" metrics={profile.collectedRangeTotals.pitching} pitching />
    </section>
</>}
    {(!section || section === "analysis") && <>
    <section className="surface-card player-period-section"><div className="player-period-heading"><h2>最近の成績</h2>
      <details className="period-date-control"><summary>{selectedAsOf.slice(5).replace("-","/")}時点 ▾</summary><label className="mlb-asof">基準日<input type="date" min={firstDate} max={lastDate}
        value={selectedAsOf} onChange={event => context("asOfDate",event.target.value)} /></label></details></div>
      <div className="segmented period-control" role="group" aria-label="期間">{([7, 14, 30] as const).map(value =>
        <button key={value} type="button" aria-pressed={period === value}
          onClick={() => setPeriod(value)}>{value}日</button>)}</div>
      {section === "analysis" && <label className="analysis-condition">条件<select value={split} onChange={event => setSplit(event.target.value as typeof split)}>{splitOptions.map(value =>
        <option key={value} value={value}>{({ total: "全体", home: "ホーム", away: "アウェー", opponent: "対戦相手", order: "打順", "batter-starter": "打者・先発", "batter-substitute": "打者・途中出場", "pitcher-starter": "投手・先発", "pitcher-reliever": "投手・救援" })[value]}</option>)}</select></label>}
      {effectiveSplit === "opponent" && <label className="mlb-asof">対戦相手<select value={activeOpponent}
        onChange={event => setOpponent(event.target.value)}>{opponents.map(team =>
          <option key={team} value={team}>{teamName(manifest, team)}</option>)}</select></label>}
      {effectiveSplit === "order" && <label className="mlb-asof">打順<select value={activeOrder}
        onChange={event => setBattingOrder(Number(event.target.value))}>{orders.map(order =>
          <option key={order} value={order}>{order}番</option>)}</select></label>}
      {games.length > 0 && (displayRoles.roles.get(player.id)==="pitcher"?<details className="advanced-disclosure"><summary>投手の期間打撃成績</summary><HistoricalMetrics metrics={batting.metrics} /></details>:<><h3 className="stat-role-label">打撃</h3><HistoricalMetrics metrics={batting.metrics} /></>)}
      {pitches.length > 0 && <><h3 className="stat-role-label">投球</h3><HistoricalMetrics metrics={pitching.metrics} pitching /></>}
      <MetricDetails title="期間・条件別の打撃詳細" metrics={batting.metrics} />
      <MetricDetails title="期間・条件別の投球詳細" metrics={pitching.metrics} pitching />
      <p className="inline-note">選択基準日までの期間。出場記録がない条件は—です。</p>
    </section>
</>}
    {section === "analysis" && (manifest.features?.directBvp === "available" || manifest.features?.situationalAnalysis === "available") &&
      <HistoricalAdvancedAnalysis playerId={player.id} season={selected}
        hasBatting={games.some(row => (row.pa ?? 0) > 0) || (games.length > 0 && pitches.length === 0)}
        hasPitching={pitches.length > 0} />}

    {(!section || section === "game-log") && <>
    <section className="surface-card"><h2>試合別成績</h2><div className="row-list">
      {log.slice(0, section === "game-log" ? 30 : 3).map(row => <Link className="ranking-entry" key={row.gameId} to={`/MLB/games/${encodeURIComponent(row.gameId)}${competition === "postseason" ? `?season=${selected}&competition=postseason` : ""}`}>
        {row.date} · {row.home ? "ホーム" : "アウェー"} · 対 {teamName(manifest, row.opponentTeamId)}
        {games.find(item => item.gameId === row.gameId) && <small>打撃: PA {format(games.find(item => item.gameId === row.gameId)?.pa)} · H {format(games.find(item => item.gameId === row.gameId)?.hits)} · HR {format(games.find(item => item.gameId === row.gameId)?.homeRuns)}</small>}
        {pitches.find(item => item.gameId === row.gameId) && <small>投球: {format(pitches.find(item => item.gameId === row.gameId)?.outsRecorded)}アウト · SO {format(pitches.find(item => item.gameId === row.gameId)?.so)} · ER {format(pitches.find(item => item.gameId === row.gameId)?.er)}</small>}</Link>)}
    </div></section>{!section && <Link className="button button--secondary" to={`${base}/game-log?season=${selected}${scopeQuery}`}>試合別成績をもっと見る</Link>}</>}
    {section === "more" && <section className="surface-card"><h2>プロフィール</h2><dl className="profile-definition"><div><dt>守備位置</dt><dd>{historicalPositions(player.positions) || "未登録"}</dd></div><div><dt>投打</dt><dd>{formatThrowBat(player.throws,player.bats)}</dd></div><div><dt>収録年</dt><dd>{player.seasons.join(" / ")}</dd></div><div><dt>所属球団</dt><dd>{player.teamIds.map(id => teamName(manifest,id)).join(" / ")}</dd></div></dl><p className="inline-note">所属球団は収録期間中の情報です。現在の所属を示すものではありません。</p></section>}
    {section === "more" && <SavedSeasonTimeline profile={profile} manifest={manifest} competition={competition} />}
    {(!section || section === "stats") && manifest.seasons.find(s=>s.season===selected)?.coverage === "complete" && <SeasonCheckpointSummary batting={seasonTotals?.batting as ExplorerValues ?? null} pitching={seasonTotals?.pitching as ExplorerValues ?? null} season={selected} playerId={player.id} competition={competition} />}
    {section === "more" && <PlayerFutureLinks base={base} historical />}
    <p className="source-note inline-note"><Link to="/MLB/sources">データ提供元・クレジット</Link></p></div>;

}

function MlbHistoricalRecords({ manifest }: { manifest: Manifest }) {
  const competition = useHistoricalCompetition();
  const [rankingParams, setRankingParams] = useSearchParams();
  const season = Number(rankingParams.get("season") ?? manifest.seasons.at(-1)!.season);
  const selectedPeriod = manifest.collectedRecordPeriods?.find(p => p.id === rankingParams.get("period"));
  const collectedRange = Boolean(selectedPeriod);
  const scopeLabel = selectedPeriod ? `${selectedPeriod.seasons[0]}–${selectedPeriod.seasons.at(-1)} · ${selectedPeriod.label}` : `${season}年`;
  const [metricId, setMetricId] = useState("batting:HR");
  const [rankingRole,setRankingRole] = useState("batting");
  const [category, setCategory] = useState<"counting" | "rate">("counting");
  const [group, setGroup] = useState("AL");
  const result = useStatic<{ coverage: string; counting: string; rate: string;
    requiredPa?: number; requiredOuts?: number;
    records: { metric: string; role: string; classification?: string; group?: string;
      rows: { playerId: string; name: string; value: number; rank: number; sample?: number; qualification?: string }[] }[]
  }>(`records/${selectedPeriod?.id ?? season}.json`);
  const displayRoles = useSeasonDisplayRoles(collectedRange?null:season);
  const effectiveCategory = collectedRange ? "counting" : category;
  const records = result.value?.records.filter(record => effectiveCategory === "counting" ? record.classification !== "rate" : record.classification === "rate" && record.group === group).filter(record => record.role === rankingRole) ?? [];
  const selected = records.find(record => `${record.role}:${record.metric}` === metricId) ?? records[0];
  return <div className="screen"><header className="competition-header records-heading"><div><p className="eyebrow">MLB · 過去記録</p><h1>個人成績</h1><Link to="/MLB/awards">タイトル・表彰歴 →</Link></div>
    <label className="competition-season"><span className="sr-only">集計期間</span><select value={selectedPeriod?.id ?? season} onChange={event => setRankingParams({ ...(manifest.collectedRecordPeriods?.some(p => p.id === event.target.value) ? { period: event.target.value } : { season: event.target.value }), ...(competition === "postseason" ? { competition } : {})})}>
      {manifest.features?.collectedCountingRecords === "available" && manifest.collectedRecordPeriods?.map(period => <option key={period.id} value={period.id}>{period.label}</option>)}
      {manifest.seasons.map(item => <option key={item.season}>{item.season}</option>)}</select></label></header>
    {result.status !== "ready" ? <Status state={result} /> : <>
      {competition === "postseason" && <p className="inline-note">ポストシーズン成績 · 安打・本塁打などの集計。レギュラーシーズンの順位・規定到達とは別です。</p>}
      {collectedRange && <p className="inline-note">{scopeLabel}。MLB通算・歴代記録ではありません。Regular / Postseasonは別集計です。</p>}
      <div className="chip-list" role="group" aria-label="ランキングの種類">{(competition === "postseason" || collectedRange ? ["counting"] as const : ["counting", "rate"] as const).map(value =>
        <button className="filter-chip" type="button" key={value} aria-pressed={effectiveCategory === value}
          onClick={() => setCategory(value)}>{value === "counting" ? "本塁打・安打など" : "打率・防御率など"}</button>)}</div>
      <div className="segmented" role="group" aria-label="記録の種類"><button aria-pressed={rankingRole === "batting"} onClick={() => setRankingRole("batting")}>打撃</button><button aria-pressed={rankingRole === "pitching"} onClick={() => setRankingRole("pitching")}>投球</button></div>
      {effectiveCategory === "rate" && <label className="mlb-asof">リーグ<select value={group} onChange={event => setGroup(event.target.value)}>
        <option value="AL">アメリカン・リーグ</option><option value="NL">ナショナル・リーグ</option></select></label>}
      {result.value![effectiveCategory] !== "ready" ? <DataState kind="unsupported" title="シーズン集計を確認中です" /> : <>
      <div className="chip-list" role="group" aria-label="記録指標">{records.map(record =>
        <button className="filter-chip" type="button" key={`${record.role}:${record.metric}`}
          aria-pressed={selected === record}
          onClick={() => setMetricId(`${record.role}:${record.metric}`)}>{({HR:"本塁打",H:"安打",RBI:"打点",SB:"盗塁",SO:"奪三振",W:"勝利",SV:"セーブ",HLD:"ホールド",AVG:"打率",OBP:"出塁率",SLG:"長打率",ERA:"防御率",K9:"K/9"} as Record<string,string>)[record.metric] ?? record.metric}</button>)}</div>
      {rankingRole==="batting"&&!collectedRange&&<details><summary>打撃の表示・集計について</summary><BattingViewControl /><p className="inline-note">表示のみ切り替えます。記録の順位・公式規定の対象は変えません。役割未確認の選手は標準表示に残します。</p></details>}
    {selected && <div className="ranking-heading"><h2><MetricLabel metric={selected.metric} label={({HR:"本塁打",H:"安打",RBI:"打点",SB:"盗塁",SO:"奪三振",W:"勝利",SV:"セーブ",HLD:"ホールド",AVG:"打率",OBP:"出塁率",SLG:"長打率",ERA:"防御率",K9:"K/9"} as Record<string,string>)[selected.metric] ?? selected.metric} /></h2><span className="inline-note">{scopeLabel}{effectiveCategory === "rate" ? ` · ${group}` : ""}</span></div>}
      {effectiveCategory === "rate" && <details className="qualification-note"><summary>{rankingRole === "batting" ? `規定 ${result.value!.requiredPa ?? "—"} 打席` : `規定 ${result.value!.requiredOuts == null ? "—" : Math.floor(result.value!.requiredOuts / 3)} 回`} · 対象選手について</summary>
        <p>AVG・OBP・SLGには公式の不足PA例外を適用します。OPS・K/9は同じ最低サンプルを使う統計順位です。選手の元の成績は変更しません。</p></details>}
      <ol className="row-list leaderboard">{selected?.rows.filter(row=>rankingRole!=="batting"||collectedRange||includesBattingRole(displayRoles.roles.get(row.playerId),battingView(rankingParams))).map(row => <li key={row.playerId}>
        <Link to={mlbRecordPlayerRoute({ playerId: row.playerId, season, competition, ...(selectedPeriod ? { period: selectedPeriod } : {}), role: selected!.role, metric: selected!.metric })}><strong className="rank-number">{row.rank}</strong><span className="rank-person"><strong>{row.name}</strong>
          {effectiveCategory === "rate" && <small>{selected.role === "batting" ? `${row.sample ?? "—"} 打席` : `${row.sample == null ? "—" : `${Math.floor(row.sample / 3)}.${row.sample % 3}`} 回`}
            {row.qualification === "qualified_by_exception" && " · 規定資格（例外適用）"}</small>}</span><strong className="rank-value">{effectiveCategory === "rate" ? row.value.toFixed(selected.metric === "ERA" || selected.metric === "K9" ? 2 : 3) : row.value}</strong></Link></li>)}</ol>
      </>}
    </>}
    <Link to="/MLB/sources">データ提供元</Link></div>;
}

export function MlbHistoricalMy({ manifest, favorites, toggle, saving }: {
  manifest: Manifest; favorites: Favorite[]; toggle: (target: FavoriteTarget) => void; saving: boolean;
}) {
  const [params, setParams] = useSearchParams();
  const season = Number(params.get("season") ?? manifest.seasons.at(-1)!.season);
  const competition = useHistoricalCompetition();
  const index = useHistoricalDirectory();
  const saved = favorites.filter(item => item.league === "MLB" && item.kind === "player");
  const byId = new Map(index.value?.players.map(player => [player.id, player]) ?? []);
  return <div className="screen"><PageHeading eyebrow="MLB / My" title="My" detail="この端末に保存しています" />
    <label className="schedule-season">過去シーズン<select value={season} onChange={e => setParams(previous => { const next = new URLSearchParams(previous); next.set("season", e.target.value); return next; })}>{!manifest.seasons.some(s => s.season === season) && <option value={season}>未収録</option>}{manifest.seasons.map(s => <option key={s.season}>{s.season}</option>)}</select></label>
    {favorites.some(f => f.league === "MLB") ? <>    <MlbPersonalDashboard directory={index} manifest={manifest} season={season} favorites={favorites} toggle={toggle} saving={saving} />
    <SectionHeader title="お気に入り選手" />
    <Link className="button" to="/NPB/my">NPBのお気に入りへ</Link>
    {index.status === "loading" ? <LoadingSkeleton /> : !saved.length ?
      <DataState kind="no-data" title="MLBのお気に入りはまだありません" action="選手を探す" to={`/MLB/search?season=${season}${competition === "postseason" ? "&competition=postseason" : ""}`} /> :
      <div className="row-list">{saved.map(item => <div className="mlb-player-row" key={item.entityId}>
        {byId.get(item.entityId) ? <Link to={`/MLB/players/${encodeURIComponent(item.entityId)}?season=${season}${competition === "postseason" || byId.get(item.entityId)?.postseasonOnly ? "&competition=postseason" : ""}`}>
          <Monogram name={byId.get(item.entityId)!.name} /><span><strong>{byId.get(item.entityId)!.name}</strong><small>{historicalPositions(byId.get(item.entityId)!.positions)}</small></span></Link> :
          <span>選手情報を確認できません</span>}
        <FavoriteButton active saving={saving} label={byId.get(item.entityId)?.name ?? "登録済み選手"}
          onClick={() => toggle(item)} />
      </div>)}</div>}</> : <section className="my-start"><p>選手・球団をフォローすると、ここで過去シーズンの成績を追えます。</p><div className="hub-links"><Link to={`/MLB/search?season=${season}${competition === "postseason" ? "&competition=postseason" : ""}`}>選手を探す →</Link><Link to={`/MLB/teams?season=${season}${competition === "postseason" ? "&competition=postseason" : ""}`}>球団を探す →</Link></div></section>}<MyLibrary league="MLB" /></div>;
}

type HistoricalRouteProps = {
  favorites: Favorite[]; toggle: (target: FavoriteTarget) => void; saving: boolean;
};
function MlbSearchEntry({ manifest, ...props }: HistoricalRouteProps & { manifest: Manifest }) {
  const [params] = useSearchParams();
  if (["team", "game", "series"].includes(params.get("kind") ?? "")) {
    if (params.get("kind") === "series" && params.get("competition") !== "postseason") {
      const next = new URLSearchParams(params); next.set("competition", "postseason");
      return <Navigate to={`/MLB/search?${next}`} replace />;
    }
    return <MlbDiscovery manifest={manifest} />;
  }
  return <MlbHistoricalSearch manifest={manifest} {...props} />;
}
export function MlbHistoricalRoutes(props: HistoricalRouteProps) {
  const location = useLocation();
  const availability = usePublishedPostseasonCapabilities();
  // Attribution belongs to the bundled app, not a successfully fetched manifest.
  const competition = historicalRouteCompetition(location.pathname, location.search);
  return location.pathname === "/MLB/sources" ? <MlbDataSources /> : <PostseasonAvailabilityContext.Provider value={availability}><HistoricalCompetitionContext.Provider value={competition}>
    <MlbHistoricalDataRoutes key={`${competition}:${location.pathname.split("/")[2]}`} {...props} />
  </HistoricalCompetitionContext.Provider></PostseasonAvailabilityContext.Provider>;
}
function MlbHistoricalDataRoutes({ favorites, toggle, saving }: HistoricalRouteProps) {
  const location = useLocation();
  const availability = usePostseasonAvailability(), competition = useHistoricalCompetition();
  const allowed = competition !== "postseason" || hasHistoricalPostseason(availability);
  const hubRoute = location.pathname.split("/")[2] === "postseason";
  const result = useStatic<Manifest>(allowed && !hubRoute ? "manifest.json" : null);
  if (!allowed) return <PostseasonPublicationState />;
  if (hubRoute) return <Routes><Route path="postseason" element={<MlbPostseasonScreen />} /><Route path="postseason/series/:seriesId" element={<MlbPostseasonScreen />} /></Routes>;
  if (result.status !== "ready") return <div className="screen">
    <PageHeading eyebrow="MLB" title="過去の記録" />
    <Status state={result} missing="この条件の過去記録は未収録です" />
    <DataState kind="unsupported" title="2026年の試合結果・選手成績は未対応" />
  </div>;
  const manifest = result.value!;
  const competitionTabs = ["search", "schedule", "records", "teams", "compare", "team-compare", "season-compare", "my", "data", "history", "matchup", "milestones"].includes(location.pathname.split("/")[2] ?? "");
  return <>{competitionTabs && <CompetitionTabs />}<Routes>
    <Route path="explore" element={<ExploreScreen league="MLB" />} />
    {(["moves", "talent", "preseason", "watch"] as const).map(feature => <Route key={feature} path={`${feature}/*`} element={<FutureFeatureScreen feature={feature} league="MLB" />} />)}
    <Route path="home" element={<MlbHistoricalHome manifest={manifest} favorites={favorites} toggle={toggle} saving={saving} />} />
    <Route path="teams" element={<MlbTeams manifest={manifest} />} />
    <Route path="teams/:teamId" element={<MlbTeamHub key={`${location.pathname}:${location.search}`} manifest={manifest} favorites={favorites} toggle={toggle} saving={saving} />} />
    <Route path="compare" element={<MlbPlayerCompare manifest={manifest} />} />
    <Route path="search" element={<MlbSearchEntry manifest={manifest} favorites={favorites} toggle={toggle} saving={saving} />} />
    <Route path="matchup" element={<MlbMatchup manifest={manifest} />} />
    <Route path="milestones" element={<MlbSeasonMilestones manifest={manifest} />} />
    <Route path="data" element={<MlbDataExplorer manifest={manifest} />} />
    <Route path="history" element={<MlbSeasonExplorer manifest={manifest} />} />
    <Route path="team-compare" element={<MlbTeamCompare manifest={manifest} favoriteTeams={favorites.filter(f => f.league === "MLB" && f.kind === "team").map(f => f.entityId)} />} />
    <Route path="season-compare" element={<SeasonCompare league="MLB" manifest={manifest} />} />
    <Route path="glossary" element={<StatGlossary league="MLB" />} />
    <Route path="schedule" element={<MlbHistoricalSchedule manifest={manifest} favorites={favorites} toggle={toggle} saving={saving} />} />
    <Route path="games/:gameId" element={<MlbHistoricalGame manifest={manifest} favorites={favorites} toggle={toggle} saving={saving} />} />
    <Route path="players/:playerId/:section?" element={<MlbHistoricalPlayer key={location.pathname.split("/")[3]} manifest={manifest} favorites={favorites} toggle={toggle} saving={saving} />} />
    <Route path="my" element={<MlbHistoricalMy manifest={manifest} favorites={favorites} toggle={toggle} saving={saving} />} />
    <Route path="analysis" element={<Navigate to="/MLB/search?focus=japan" replace />} />
    <Route path="awards" element={<HonorsScreen league="MLB"/>}/>
    <Route path="records" element={<MlbHistoricalRecords manifest={manifest} />} />
    <Route path="form" element={<Suspense fallback={<p role="status">読み込み中…</p>}><HistoricalFormScreen manifest={manifest} favorites={favorites} toggle={toggle} saving={saving} /></Suspense>} />
    <Route path="weekly" element={<Suspense fallback={<p role="status">週間レポートを読み込み中…</p>}><MlbWeeklyScreen manifest={manifest}/></Suspense>}/>
    <Route path="monthly" element={<Suspense fallback={<p role="status">月間レポートを読み込み中…</p>}><MonthlyScreen league="MLB" manifest={manifest}/></Suspense>}/>
    <Route path="ranking" element={<Navigate to="/MLB/records" replace />} />
    <Route path="sources" element={<MlbDataSources />} />
    <Route path="favorites" element={<Navigate to="/MLB/my" replace />} />
    <Route path="players" element={<Navigate to={historicalSearchPath(location.search)} replace />} />
    <Route path="*" element={<Navigate to="/MLB/home" replace />} />
  </Routes></>;
}
