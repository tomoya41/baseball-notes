// Japanese Wikipedia contributors, CC BY-SA 4.0. Only the main tournaments,
// excluding exhibitions. Page IDs refer to linked player articles, never NPB IDs.
import { wbc2023JapanStats, wbc2023JapanStatsRevision } from "./wbc-2023-japan-stats";
import { premier122024JapanStatsRevision } from "./premier12-2024-japan-stats";

const player = (id: number) => `international:player:jawiki:${id}`;
// Revised selection as of March 14. Neither the reserve list nor withdrawn players
// are in this snapshot. Being selected is not evidence of appearing in a game.
const roster = [
  ["投手", [1276336, 3933545, 2622429, 4012623, 4475539, 5145471, 4237529, 3610515, 3322875, 3866773, 4336967, 4251765, 4029818, 3378021, 3609119]],
  ["捕手", [2232184, 3712110, 1610194]],
  ["内野手", [2225661, 3520387, 4240485, 2231674, 4244362, 3118995, 2893785, 3787489]],
  ["外野手", [2459898, 3700545, 4463972, 3325410]],
] as const;
const firstAnnouncement = new Set([3520387, 4240485, 2459898, 2232184, 1276336, 3933545, 4012623, 5145471, 3610515, 3322875, 3787489]);
const names = new Map<number, string>(wbc2023JapanStats.map(row => [row.pageId, row.name]));
names.set(3609119, "山﨑颯一郎");
export const wbc2023Selections = roster.flatMap(([position, ids]) => ids.map(id => ({
  id: player(id), name: names.get(id)!, position,
  date: id === 3609119 ? "2023-03-14" : id === 2231674 ? "2023-03-01" : firstAnnouncement.has(id) ? "2023-01-06" : "2023-01-26",
})));

type Line = readonly [date: string, sides: string, decision: "W" | "L", pitcher: number, hitters: readonly [number, number][], save?: number];
function highlights(edition: string, sourceRevisionId: string, lines: Line[]) {
  return lines.map(([date, sides, result, pitcher, hitters, save]) => ({
    gameId: `international:game:${edition}:${date}:${sides}`, teamId: "international:team:jpn",
    ...(result === "W" ? { winningPitcherId: player(pitcher) } : { losingPitcherId: player(pitcher) }),
    ...(save ? { savePitcherId: player(save) } : {}),
    homeRuns: hitters.map(([id, count]) => ({ playerId: player(id), count })),
    // Empty lists here are verified zeros, checked against the tournament totals.
    ...(!hitters.length ? { noHomeRuns: true as const } : {}),
    source: { sourceRevisionId, sourceRecordId: `試合結果/${date}/勝敗投手・本塁打${save ? "・セーブ" : ""}` },
  }));
}

export const wbc2023Highlights = highlights("wbc:2023", wbc2023JapanStatsRevision, [
  ["2023-03-09", "chn-jpn", "W", 5145471, [[4240485, 1]]],
  ["2023-03-10", "kor-jpn", "W", 1276336, [[2459898, 1]]],
  ["2023-03-11", "cze-jpn", "W", 4012623, [[4240485, 1]], 4029818],
  ["2023-03-12", "jpn-aus", "W", 3610515, [[5145471, 1]]],
  ["2023-03-16", "ita-jpn", "W", 5145471, [[3118995, 1], [3325410, 1]]],
  ["2023-03-20", "mex-jpn", "W", 4475539, [[3325410, 1]]],
  ["2023-03-21", "usa-jpn", "W", 3322875, [[3787489, 1], [3118995, 1]], 5145471],
]);
export const premier122024Highlights = highlights("premier12:2024", premier122024JapanStatsRevision, [
  ["2024-11-13", "aus-jpn", "W", 4074931, []],
  ["2024-11-15", "kor-jpn", "W", 4463322, [[4037204, 1]]],
  ["2024-11-16", "jpn-tpe", "W", 3528446, [[3520387, 1]], 4475539],
  ["2024-11-17", "cub-jpn", "W", 3750723, [], 3514754],
  ["2024-11-18", "jpn-dom", "W", 4074931, []],
  ["2024-11-21", "usa-jpn", "W", 4463322, [[3858983, 2]]],
  ["2024-11-22", "ven-jpn", "W", 4074931, [[3586306, 1], [4240485, 1]]],
  ["2024-11-23", "tpe-jpn", "W", 4490620, [[3304798, 1]]],
  ["2024-11-24", "tpe-jpn", "L", 3933545, []],
]);
