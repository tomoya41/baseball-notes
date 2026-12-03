import { samurai2024CzechId } from "./samurai-exhibitions";
import { premier122024JapanStats, premier122024JapanStatsRevision } from "./premier12-2024-japan-stats";

// Japanese Wikipedia contributors, CC BY-SA 4.0. Only the Czech exhibition section is admitted.
// The battery is a set of players here: the source groups some catchers with pitchers.
const games = [
  { date: "2024-11-09", sides: "cze-jpn",
    starters: [2510896, 3858983, 3858956, 4240485, 3106727, 4037204, 3581354, 3586306, 3520387],
    battery: [4251765, 3528446, 4490620, 4475539, 3586306, 4490453] },
  { date: "2024-11-10", sides: "jpn-cze",
    starters: [2510896, 3858983, 3858956, 4037204, 3106727, 4240485, 3521502, 4029832, 4031306],
    battery: [4236478, 3933545, 4463322, 4264331, 3514754, 3896099, 3750723, 4031306, 4490453] },
];

export const czech2024PageIds = new Set(games.flatMap(game => [...game.starters, ...game.battery]));
// Both sections link to the same player articles. Only their display names are reused here.
export const czech2024Names = new Map(premier122024JapanStats.filter(row => czech2024PageIds.has(row.pageId))
  .map(row => [`international:player:jawiki:${row.pageId}`, row.name] as const));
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
