import { wbc2023JapanStatsRevision } from "./wbc-2023-japan-stats";

// Japanese Wikipedia contributors, CC BY-SA 4.0. Audited against the seven official box scores.
// The two Maki home runs establish appearances in the China and Czechia games.
const games = [
  ["2023-03-09", "chn-jpn", "2021014453", [4463972, 2459898, 5145471, 3787489, 3325410, 3118995, 2225661, 3520387, 2232184, 4240485, 3933545, 3866773, 4237529]],
  ["2023-03-10", "kor-jpn", "2021014455", [4463972, 2459898, 5145471, 3787489, 3325410, 3118995, 4240485, 3520387, 1610194, 1276336, 3322875, 4336967, 2622429, 4251765, 3712110]],
  ["2023-03-11", "cze-jpn", "2021014457", [4463972, 2459898, 5145471, 3787489, 3325410, 2225661, 2893785, 4244362, 2232184, 4012623, 4336967, 4029818, 4240485]],
  ["2023-03-12", "jpn-aus", "2021014459", [4463972, 2459898, 5145471, 3787489, 3325410, 3118995, 2225661, 4244362, 1610194, 3610515, 3378021, 4475539, 3866773, 4251765, 3712110]],
  ["2023-03-16", "ita-jpn", "2021014489", [4463972, 2459898, 5145471, 3325410, 3787489, 3118995, 4240485, 3520387, 2232184, 4237529, 3322875, 1276336, 4475539, 1610194]],
  ["2023-03-20", "mex-jpn", "2021014493", [4463972, 2459898, 5145471, 3325410, 3787489, 3118995, 2225661, 3520387, 1610194, 4012623, 3610515, 3866773, 4475539, 2232184, 3712110]],
  ["2023-03-21", "usa-jpn", "2021014494", [4463972, 2459898, 5145471, 3325410, 3787489, 3118995, 2225661, 3520387, 1610194, 3322875, 3933545, 4251765, 4237529, 4475539, 1276336]],
] as const;

export const wbc2023Id = "international:tournament:wbc:2023";
export const wbc2023AppearanceSource = {
  sourceRevisionId: wbc2023JapanStatsRevision, sourceRecordId: "試合結果/打順・バッテリー・本塁打",
};
export const wbc2023Appearances = games.flatMap(([date, sides, , players]) => players.map(pageId => ({
  kind: "appeared", competition: "international", tournamentId: wbc2023Id, teamId: "international:team:jpn",
  gameId: "international:game:wbc:2023:" + date + ":" + sides, playerId: "international:player:jawiki:" + pageId,
  date, source: { ...wbc2023AppearanceSource, sourceRecordId: "試合結果/" + date + "/打順・バッテリー・本塁打" },
})));

export const wbc2023OfficialBoxes = new Map(games.map(([date, , boxId]) => [
  date, "https://www.japan-baseball.jp/jp/team/topteam/score/wbc/game" + boxId + "/table.html",
]));
