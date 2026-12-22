import { DailyMvp } from "./daily-mvp";
import { useEffect,useRef,useState } from "react";
import { Link,useSearchParams } from "react-router-dom";
import { z } from "zod";
import { readGameDateForManifest, readLatestSavedResultDay, type GameSurfaceReader } from "../application/game-surface";
import { type GameDateIndex,type GameManifest,type GameIndexRow } from "../domain/npb-game-index";
import { outsideReviewedNpbRegularCalendar } from "../data/npb-season-metadata";
import { npbScheduleTeam } from "../domain/npb-game-navigation";
import { internationalDetailIn, internationalTournamentIn } from "../data/international-official-links";
import { npbTeamShortName } from "../presentation/npb-team-names";
import { DataState,LoadingSkeleton,PageHeading } from "./components";
import { DateRibbon, ScoreboardRow } from "./design-system";
import { TeamFavorite, type FavoriteActions } from "./team-favorite";
import { InternationalGameEntry } from "./international-game-entry";
import { usePublicDataRevalidation } from "./use-public-data-revalidation";
import "./npb-experience.css";
const statusLabel={final:"試合終了",scheduled:"開始前",postponed:"延期",canceled:"中止",suspended:"中断",unknown:"状態未確認"};
const dateSchema = z.iso.date();
function outsideGameRange(date: string, manifest: GameManifest) {
  return !dateSchema.safeParse(date).success || date < manifest.from || date > manifest.to;
}
function gameDetailLabel(game: GameIndexRow): string {
  if (game.status !== "final") return "試合情報";
  if (!game.detailAvailable || !game.battingAvailable && !game.pitchingAvailable)
    return game.home.score === null && game.away.score === null ? "試合情報のみ収録" : "スコアのみ収録";
  return game.battingAvailable && game.pitchingAvailable && game.completeness === "complete" ? "出場選手・個人成績" : "個人成績は一部収録";
}
export function GameLinks({games,team}:{games:readonly GameIndexRow[];team?:string | undefined}){return <div className="scoreboard-list">{games.map(g=><ScoreboardRow key={g.gameId}
  to={`/NPB/games/${encodeURIComponent(g.gameId)}?${new URLSearchParams({date:g.date,...(team?{team}:{})})}`} away={g.away.name} home={g.home.name} awayId={g.away.id} homeId={g.home.id} awayScore={g.away.score} homeScore={g.home.score}
  date={g.date.slice(5).replace("-","/")} status={g.status === "scheduled" && g.scheduledTime ? `${g.scheduledTime} JST` : statusLabel[g.status]}
  gameNumber={g.gameNumber > 1 ? g.gameNumber : undefined} partial={g.status === "final" && g.completeness !== "complete"}
  detailLabel={gameDetailLabel(g)} />)}</div>;}
export function GameDateView({payload,team}:{payload:GameDateIndex;team?:string | undefined}){
  const games = team ? payload.games.filter(g => g.home.id === team || g.away.id === team) : payload.games;
  const failed = payload.coverage === "failed";
  const emptyTitle = payload.coverage === "no_games" ? "試合なし"
    : failed ? "この日の試合データを取得できませんでした"
    : payload.coverage === "unknown" && payload.games.length === 0 && outsideReviewedNpbRegularCalendar(payload.date) ? "公式戦の収集対象期間外です"
    : team && payload.coverage === "complete" ? "この球団の収録試合はありません"
    : team ? "この球団の試合を確認できていません" : "この日の試合を確認できていません";
  return <>
  {games.length > 0 && (payload.coverage === "partial" || failed) && <p role="status">
    {failed ? "一部データを取得できなかったため、保存済みの試合を表示します。" : "この日の試合データは一部収録です。"}
  </p>}
  {games.length ? <GameLinks games={games} team={team}/>
    : <DataState kind={failed ? "source-unavailable" : "no-data"} title={emptyTitle}/>}
  {!team&&<DailyMvp key={payload.date} date={payload.date} index={payload}/>}
</>;}
export function NpbScheduleScreen({repository,favorites=[],toggle,saving=false}:{repository:GameSurfaceReader;favorites?:FavoriteActions["favorites"];toggle?:FavoriteActions["toggle"];saving?:boolean}){
  const [params,setParams]=useSearchParams(),dateParam=params.get("date");
  const team = npbScheduleTeam(params);
  const unfiltered = new URLSearchParams(params);
  unfiltered.delete("team");
  const [snapshot, setSnapshot] = useState<{ manifest: GameManifest; day: GameDateIndex | null; savedResultDay?: string } | null>(null);
  const [failure, setFailure] = useState<{ selection: string | null } | null>(null);
  const [attempt,setAttempt]=useState(0);
  const internationalOpen = params.get("view") === "international";
  const internationalTournament = internationalOpen ? internationalTournamentIn(params) : undefined;
  const internationalDetail = internationalTournament ? internationalDetailIn(params) : undefined;
  const setInternationalOpen = (open: boolean) => {
    if (open === internationalOpen) return;
    const next = new URLSearchParams(params);
    if (open) next.set("view", "international");
    else {
      next.delete("view");
      next.delete("tournament");
      next.delete("statRole");
      next.delete("section");
    }
    setParams(next);
  };
  const selectInternationalTournament = (id: string) => {
    const next = new URLSearchParams(params);
    next.set("view", "international");
    next.set("tournament", id);
    next.delete("statRole");
    next.delete("section");
    setParams(next);
  };
  const revision = usePublicDataRevalidation();
  const manifestRequest = useRef<{
    repository: GameSurfaceReader; attempt: number; revision: number;
    value: Promise<{ manifest: GameManifest; remember: (() => Promise<void>) | undefined }>;
  } | null>(null);
  const manifest = snapshot?.manifest;
  const savedResultDay = !team && dateParam === null ? snapshot?.savedResultDay : undefined;
  const date = dateParam ?? savedResultDay ?? manifest?.effectiveDate;
  const payload = snapshot?.day && snapshot.day.date === date ? snapshot.day : null;
  const outsideRange = Boolean(manifest && date !== undefined && outsideGameRange(date, manifest));
  const failed = failure?.selection === dateParam;
  const showSavedResultByDefault = dateParam === null && !team;
  useEffect(() => {
    let active = true;
    void (async () => {
      let nextManifest: GameManifest | undefined;
      try {
        let request = manifestRequest.current;
        if (!request || request.repository !== repository || request.attempt !== attempt || request.revision !== revision) {
          let remember: (() => Promise<void>) | undefined;
          const value = repository.manifest(save => { remember = save; }).then(manifest => ({ manifest, remember }));
          request = { repository, attempt, revision, value };
          manifestRequest.current = request;
        }
        const staged = await request.value;
        nextManifest = staged.manifest;
        if (!active) return;
        const selectedDate = dateParam ?? nextManifest.effectiveDate;
        const rememberDays: (() => Promise<void>)[] = [];
        let day = outsideGameRange(selectedDate, nextManifest) ? null
          : await readGameDateForManifest(repository, nextManifest, selectedDate, save => { rememberDays.push(save); });
        if (!active) return;
        if (day && showSavedResultByDefault) {
          day = await readLatestSavedResultDay(repository, nextManifest, day, save => { rememberDays.push(save); });
        }
        if (!active) return;
        if (day) await Promise.all([staged.remember?.(), ...rememberDays.map(save => save())]);
        if (active) {
          setSnapshot({ manifest: nextManifest, day,
            ...(day && day.date !== selectedDate ? { savedResultDay: day.date } : {}) });
          setFailure(null);
        }
      } catch {
        if (!active) return;
        if (nextManifest) {
          const available = nextManifest;
          setSnapshot(previous => previous ?? { manifest: available, day: null });
        }
        setFailure({ selection: dateParam });
      }
    })();
    return () => { active = false; };
  }, [attempt, dateParam, repository, revision, showSavedResultByDefault]);
  const change=(next:string)=>{if(next===date)return;setParams(previous=>{const nextParams=new URLSearchParams(previous);nextParams.set("date",next);return nextParams;});};
  const retry=()=>setAttempt(value=>value+1);
  const effectiveDateParams = new URLSearchParams(params);
  if (manifest) effectiveDateParams.set("date", manifest.effectiveDate);
  const undatedParams = new URLSearchParams(params);
  undatedParams.delete("date");
  return <div className="screen game-schedule"><PageHeading eyebrow="NPB · Games" title="日程・結果"/>
    <nav className="game-competition-nav" aria-label="試合の種類">
      {internationalOpen
        ? <button type="button" onClick={() => setInternationalOpen(false)}>公式戦</button>
        : <Link to="/NPB/schedule" aria-current="page">公式戦</Link>}
      <Link to="/NPB/postseason">ポストシーズン</Link>
      <button type="button" aria-controls="international-game-entry" aria-expanded={internationalOpen}
        onClick={() => setInternationalOpen(!internationalOpen)}>侍ジャパン</button>
    </nav>
    <InternationalGameEntry expanded={internationalOpen} onToggle={setInternationalOpen}
      selected={internationalTournament} onSelect={selectInternationalTournament}
      detail={internationalDetail}/>
    <div className="game-date-summary">
      <span>{manifest ? <>公開基準日 <time dateTime={manifest.effectiveDate}>{manifest.effectiveDate}</time></> : "保存済みの公式戦を確認"}</span>
      {savedResultDay && <span>直近の収録結果 <time dateTime={savedResultDay}>{savedResultDay}</time></span>}
    </div>
    {manifest&&date&&!outsideRange&&<DateRibbon date={date} min={manifest.from} max={manifest.to} onChange={change} />}
    {team&&<div className="game-collection-scope"><strong>{npbTeamShortName(team)}の試合</strong><Link to={`/NPB/schedule${unfiltered.size?`?${unfiltered}`:""}`}>すべての球団を表示</Link></div>}
    {failed?<>{payload?<p className="inline-note" role="status">更新を確認できないため、保存済みの日程を表示しています。</p>:<DataState kind="source-unavailable" title="日程を読み込めません"/>}<button className="button button--secondary" onClick={retry}>日程を再読み込み</button></>:
      outsideRange && manifest ? <><DataState kind="unsupported" title={date && outsideReviewedNpbRegularCalendar(date)
        ? "公式戦の収集対象期間外です" : "指定日の試合は収録範囲外です"}/>
        <Link className="button button--secondary" to={`?${undatedParams}`}>保存済みの日付へ</Link></> :
      !payload&&<LoadingSkeleton/>}
    {payload&&<GameDateView payload={payload} team={team}/>}
    <nav className="game-collection-scope" aria-label="収録状況と関連日程">
      {savedResultDay && <Link to={`?${effectiveDateParams}`}>基準日の収録状況 →</Link>}
      <Link to="/NPB/preseason">オープン戦 · 未収録</Link>
    </nav>
    {!team&&payload&&toggle&&<details><summary>この日の球団をフォロー</summary><div className="row-list">{[...new Map(payload.games.flatMap(g=>[g.away,g.home]).map(t=>[t.id,t])).values()].map(t=><div className="surface-favorite" key={t.id}><Link className="player-row" to={`/NPB/teams/${encodeURIComponent(t.id)}`}>{t.name}</Link><TeamFavorite league="NPB" teamId={t.id} name={t.name} favorites={favorites} toggle={toggle} saving={saving}/></div>)}</div></details>}
  </div>;
}
