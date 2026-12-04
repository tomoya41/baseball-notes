import { premier122024JapanStatsRevision } from "./premier12-2024-japan-stats";

// Japanese Wikipedia contributors (CC BY-SA 4.0), opening round through the final.
// IDs come from the linked starters and battery; one appearance per player and game.
const games = [
  ["2024-11-13", "aus-jpn", [2510896, 3858983, 3858956, 4037204, 3106727, 4240485, 3521502, 4029832, 3586306, 4074931, 4050017, 3514754, 3896099, 3750723]],
  ["2024-11-15", "kor-jpn", [2510896, 3858983, 3858956, 4037204, 3106727, 4240485, 3521502, 4029832, 3586306, 4251765, 4463322, 3514754, 4475539]],
  ["2024-11-16", "jpn-tpe", [2510896, 3858983, 3858956, 4037204, 3581354, 4240485, 3520387, 4029832, 3586306, 3528446, 4264331, 4490620, 4475539]],
  ["2024-11-17", "cub-jpn", [2510896, 3858983, 3858956, 4037204, 3106727, 4240485, 3520387, 3581354, 4031306, 4236478, 4050017, 4264331, 3750723, 3514754]],
  ["2024-11-18", "jpn-dom", [3304798, 3521502, 3581354, 4037204, 3106727, 3586306, 4029832, 4031306, 4238507, 3933545, 4074931, 4463322, 4050017, 4490620, 4490453]],
  ["2024-11-21", "usa-jpn", [2510896, 3858983, 3858956, 4037204, 3106727, 4240485, 3520387, 3581354, 3586306, 4251765, 4463322, 4490620, 3514754, 4050017]],
  ["2024-11-22", "ven-jpn", [2510896, 3858983, 3858956, 4037204, 3106727, 4240485, 3520387, 3581354, 3586306, 3528446, 4074931, 4264331, 3750723, 3514754, 4475539]],
  ["2024-11-23", "tpe-jpn", [3304798, 4031306, 3858956, 4037204, 3581354, 4029832, 3521502, 4490453, 4238507, 4236478, 3750723, 4490620, 4050017]],
  ["2024-11-24", "tpe-jpn", [2510896, 3858983, 3858956, 4037204, 3106727, 4240485, 3520387, 3581354, 3586306, 3933545, 4463322, 3514754, 4475539]],
] as const;

export const premier122024Id = "international:tournament:premier12:2024";
export const premier122024AppearanceSource = {
  sourceRevisionId: premier122024JapanStatsRevision, sourceRecordId: "試合結果/打順・バッテリー",
};
export const premier122024Appearances = games.flatMap(([date, sides, players]) => players.map(pageId => ({
  kind: "appeared", competition: "international", tournamentId: premier122024Id,
  teamId: "international:team:jpn", playerId: "international:player:jawiki:" + pageId,
  gameId: "international:game:premier12:2024:" + date + ":" + sides,
  date, source: { ...premier122024AppearanceSource, sourceRecordId: "試合結果/" + date + "/打順・バッテリー" },
})));

export const premier122024OfficialBoxes = new Map(games.map(([date]) => [
  date, "https://www.japan-baseball.jp/jp/team/topteam/score/" + date.replaceAll("-", "") + "_1/table.html",
]));
