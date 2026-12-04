import { samurai2024CzechId } from "./samurai-exhibitions";
import { premier122024JapanStats, premier122024JapanStatsRevision } from "./premier12-2024-japan-stats";

// Japanese Wikipedia contributors, CC BY-SA 4.0. Only the Czech exhibition section is admitted.
// The battery is a set of players here: the source groups some catchers with pitchers.
const games = [
  { date: "2024-11-09", sides: "cze-jpn", homeRunHitter: 3858956, winningPitcher: 3528446,
    starters: [2510896, 3858983, 3858956, 4240485, 3106727, 4037204, 3581354, 3586306, 3520387],
    battery: [4251765, 3528446, 4490620, 4475539, 3586306, 4490453] },
  { date: "2024-11-10", sides: "jpn-cze", homeRunHitter: 4037204, winningPitcher: 4236478,
    starters: [2510896, 3858983, 3858956, 4037204, 3106727, 4240485, 3521502, 4029832, 4031306],
    battery: [4236478, 3933545, 4463322, 4264331, 3514754, 3896099, 3750723, 4031306, 4490453] },
];

// The Oct 28 announcement explicitly lists the revised joint squad for the Czech
// series and Premier12. Copy only the reviewed ID/position groups from the CC roster.
const squad = [
  ["投手", [4475539, 4463322, 4251765, 3933545, 4236478, 3528446, 3514754, 4264331, 3750723, 3896099, 4490620, 4050017, 4074931]],
  ["捕手", [4490453, 3586306, 4031306]],
  ["内野手", [4240485, 3521502, 3520387, 3304798, 3106727, 4029832, 3858983]],
  ["外野手", [4037204, 4238507, 3581354, 3858956, 2510896]],
] as const;
const addedOctober28 = new Set([4074931, 3521502, 3304798, 2510896]);
const namesByPage = new Map<number, string>(premier122024JapanStats.map(row => [row.pageId, row.name]));
export const czech2024PageIds = new Set<number>(squad.flatMap(([, ids]) => [...ids]));
export const czech2024Selections = squad.flatMap(([position, ids]) => ids.map(pageId => ({
  id: `international:player:jawiki:${pageId}`, name: namesByPage.get(pageId)!, position,
  date: addedOctober28.has(pageId) ? "2024-10-28" : "2024-10-09",
})));
export const czech2024AppearanceSource = {
  sourceRevisionId: premier122024JapanStatsRevision, sourceRecordId: "チェコ戦/オーダー・バッテリー",
};
export const czech2024Appearances = games.flatMap(({date, sides, starters, battery}) =>
  [...new Set([...starters, ...battery])].map(pageId => ({
    kind: "appeared", competition: "international", tournamentId: samurai2024CzechId, teamId: "international:team:jpn",
    playerId: `international:player:jawiki:${pageId}`, gameId: `international:game:exhibition:2024:czechia:${date}:${sides}`, date,
    source: { ...czech2024AppearanceSource, sourceRecordId: `チェコ戦/${date}/オーダー・バッテリー` },
  })),
);

// Each linescore credits one Japanese home run and names a winning pitcher.
export const czech2024Highlights = games.map(({date, sides, homeRunHitter, winningPitcher}) => ({
  gameId: `international:game:exhibition:2024:czechia:${date}:${sides}`,
  teamId: "international:team:jpn", winningPitcherId: `international:player:jawiki:${winningPitcher}`,
  homeRuns: [{ playerId: `international:player:jawiki:${homeRunHitter}`, count: 1 }],
  source: { sourceRevisionId: premier122024JapanStatsRevision, sourceRecordId: `チェコ戦/${date}/本塁打・勝利投手` },
}));
