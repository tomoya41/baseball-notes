import { clubStyle } from "../presentation/club-style";
import { battingDisplayRole, battingView, includesBattingRole } from "../domain/player-display-role";
import { BattingViewControl } from "./player-display-role";
import { useMemo, useState } from "react";
import { ChevronRight, Search } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { searchNpbPlayers, type NpbPlayerDirectory } from "../domain/npb-player-directory";
import { positionDefinitions } from "../domain/baseball-terms";
import type { Favorite } from "../domain/models";
import { DataState, FavoriteButton, LoadingSkeleton, PageHeading } from "./components";
import { DiscoveryNavigation } from "./discovery";
import { PlayerListTools } from "./signature";
import { CollectionButton } from "./personal-library";
import { LifecycleLinks } from "./npb-lifecycle";
import { useNpbPlayerDirectory, type DirectoryReader, type DirectoryState } from "./use-npb-player-directory";

type Role = "all" | "batter" | "pitcher";

export function NpbPlayerSearchView({ directory, state, query, onQueryChange, teamId, onTeamChange,
  role, onRoleChange, retry, retrying = false, favorites=[],toggle,saving=false }: { directory: NpbPlayerDirectory | null; state: DirectoryState;
  favorites?:Favorite[]|undefined;toggle?:((target:Pick<Favorite,"kind"|"entityId"|"league">)=>void)|undefined;saving?:boolean|undefined;
  query: string; onQueryChange: (value: string) => void; teamId: string; onTeamChange: (value: string) => void;
  role: Role; onRoleChange: (value: Role) => void; retry?: () => void; retrying?: boolean }) {
  const [displayParams, setDisplayParams] = useSearchParams();
  const filtered = Boolean(query || teamId || role !== "all");
  const resetFilters = () => {
    const next = new URLSearchParams(displayParams);
    for (const key of ["q", "team", "role", "battingView"]) next.delete(key);
    setDisplayParams(next, { replace: true });
  };
  const players = useMemo(() => directory ? searchNpbPlayers(directory.players, query,
    { teamId, role }).filter(p=>role!=="batter"||includesBattingRole(battingDisplayRole(p.position?[p.position]:[]),battingView(displayParams))) : [], [directory, query, teamId, role, displayParams]);
  const teams = useMemo(() => new Map(directory?.teams.map((team) => [team.id, team.shortName]) ?? []), [directory]);
  const [limit, setLimit] = useState(80);
  const filterKey = `${query}:${teamId}:${role}`;
  const [expandedKey, setExpandedKey] = useState(filterKey);
  const visibleLimit = expandedKey === filterKey ? limit : 80;
  return <div className="screen npb-player-search">
    <PageHeading eyebrow="プロフィール・年度別成績" title="選手検索" />
    {directory && <label className="search-field"><Search size={20} aria-hidden="true" />
      <span className="sr-only">選手名を検索</span>
      <input type="search" placeholder="選手名を入力" value={query}
        onChange={(event) => onQueryChange(event.target.value)} />
    </label>}
    <DiscoveryNavigation league="NPB" />

    {!directory && (state === "error" ? <DataState kind="source-unavailable" title="選手一覧を取得できませんでした" /> : <LoadingSkeleton />)}
    {state === "error" && <>
      {directory && <p className="inline-note" role="status">更新を確認できないため、保存済みの選手一覧を表示しています。</p>}
      {retry && <button type="button" className="button button--secondary" onClick={retry} disabled={retrying}>
        {retrying ? "選手情報を確認中" : "選手情報を再読み込み"}
      </button>}
    </>}
    {directory && <>
      <div className="npb-directory-filter">
        <label htmlFor="npb-directory-team">球団から探す</label>
        <select id="npb-directory-team" value={teamId} onChange={(event) => onTeamChange(event.target.value)}>
          <option value="">すべての球団</option>
          {directory.teams.map((team) => <option key={team.id} value={team.id}>{team.shortName}</option>)}
        </select>
      </div>
      {teamId && teams.has(teamId) && <Link className="text-link" to={`/NPB/teams/${encodeURIComponent(teamId)}/players`}>{teams.get(teamId)}の選手を背番号・年度で探す →</Link>}
      <div className="chip-list npb-directory-roles" role="group" aria-label="記録の種類">
        {([{ id: "all", label: "すべて" }, { id: "batter", label: "打撃あり" },
          { id: "pitcher", label: "投球あり" }] as const).map((item) =>
          <button key={item.id} type="button" className="filter-chip" aria-pressed={role === item.id}
            onClick={() => onRoleChange(item.id)}>{item.label}</button>)}
      </div>
      {role==="batter"&&<BattingViewControl />}
      <div className="list-heading"><strong>{filtered ? "検索結果" : "選手一覧"}</strong>
        <span aria-live="polite" aria-atomic="true">{players.length}人</span>
        {filtered && <button type="button" className="clear-player-filters" onClick={resetFilters}>条件をクリア</button>}
      </div>
      {players.length ? <div className="row-list">{players.slice(0, visibleLimit).map((player) =>
        <div className="surface-favorite search-player-row" key={player.playerId}><Link className="player-row npb-directory-row" style={clubStyle(player.teamId ?? undefined)}
          to={`/NPB/players/${encodeURIComponent(player.playerId)}`} state={{ npbPlayerSearch: displayParams.toString() }}>
          <span className="player-row__body"><strong>{player.displayName}</strong>
            <small>{player.teamId ? teams.get(player.teamId) : "所属球団未登録"}
              {player.position ? ` · ${positionDefinitions[player.position]}` : ""}
              {player.battingAvailable || player.pitchingAvailable ?
                ` · ${[player.battingAvailable && "打撃", player.pitchingAvailable && "投球"].filter(Boolean).join("・")}データあり` :
                " · 直近の成績は未収録"}</small>
          </span><ChevronRight className="row-chevron" size={19} aria-hidden="true" />
        </Link><PlayerListTools name={player.displayName}><Link className="compare-add" aria-label={`${player.displayName}を比較に追加`} to={`/NPB/compare?players=${encodeURIComponent(player.playerId)}&role=${player.pitchingAvailable && !player.battingAvailable ? "pitching" : "batting"}`}>比較</Link><CollectionButton league="NPB" playerId={player.playerId} name={player.displayName} /></PlayerListTools>{toggle&&<FavoriteButton active={favorites.some(f=>f.league==="NPB"&&f.kind==="player"&&f.entityId===player.playerId)}
          saving={saving} label={player.displayName} onClick={()=>toggle({kind:"player",league:"NPB",entityId:player.playerId})}/>}</div>)}</div> : <DataState kind="no-data" title="該当する選手が見つかりません" />}
      {players.length > visibleLimit && <button className="button button--secondary" onClick={() => { setExpandedKey(filterKey); setLimit(visibleLimit + 80); }}>さらに80人を表示</button>}
      <p className="npb-directory-note">保存済み選手情報から表示しています。守備位置が未登録の選手は表示を省略します。</p>
    </>}
    <details className="search-related"><summary>同期・過去の選手・シリーズから探す</summary><LifecycleLinks />
    <Link className="text-link" to={`/NPB/history?season=2025&q=${encodeURIComponent(query)}`}>過去の選手・OBを探す →</Link>
    <Link className="text-link" to="/NPB/compare">選手比較 →</Link>
    <Link className="text-link" to="/NPB/cs?season=2026">CSの収録試合・選手 →</Link></details>
  </div>;
}

export function NpbPlayerSearch({ repository,favorites,toggle,saving }: { repository: DirectoryReader;
  favorites?:Favorite[]|undefined;toggle?:((target:Pick<Favorite,"kind"|"entityId"|"league">)=>void)|undefined;saving?:boolean|undefined }) {
  const { directory, state, retry, retrying } = useNpbPlayerDirectory(repository);
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "", teamId = params.get("team") ?? "";
  const role: Role = params.get("role") === "batter" ? "batter" : params.get("role") === "pitcher" ? "pitcher" : "all";
  const update = (key: string, value: string) => { const next = new URLSearchParams(params); if (value) next.set(key, value); else next.delete(key); setParams(next, { replace: true }); };
  return <NpbPlayerSearchView directory={directory} state={state} retry={retry} retrying={retrying} query={query} onQueryChange={value => update("q", value)}
    teamId={teamId} onTeamChange={value => update("team", value)} role={role} onRoleChange={value => update("role", value)} favorites={favorites} toggle={toggle} saving={saving} />;
}
