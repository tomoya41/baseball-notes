import { expect, it } from "vitest";
import { internationalOfficialTournaments } from "../src/data/international-official-links";
import { japanPlayerTournamentRecords, japanResultsByTournament, japanSelectionsByTournament } from "../src/data/international-japan-results";
import { apbc2026Batteries, apbc2026BatteryRevision } from "../src/data/apbc-2026-battery-appearances";
import { wbc2026LineupRevision } from "../src/data/wbc-2026-japan-lineups";
import npbProfileIdentities from "../src/data/npb-free-profile-identities.json";
import { savedGameMvpInputs } from "../src/domain/daily-mvp";
import { playerGameBattingSchema, playerGamePitchingSchema } from "../src/domain/game-facts";
import { internationalGameSchema, internationalParticipationSchema, internationalTournamentEvidenceSchema,
  internationalTournamentSchema } from "../src/domain/international-competition";
import { npbCompetitionScopeSchema } from "../src/domain/npb-competition";
import { gameDateIndexSchema } from "../src/domain/npb-game-index";
import { mvpFixture } from "./fixtures/daily-mvp";

const japanGameAppearances = (id: string) => japanPlayerTournamentRecords(id)
  .filter(row => row.confirmedGames > 0).map(({ tournamentId, confirmedGames }) => ({ tournamentId, confirmedGames }));
const japanPlayerTournamentStats = (id: string) => japanPlayerTournamentRecords(id).flatMap(row => row.stats);

it("keeps verified saves separate from wins, unrecorded saves and domestic statistics", () => {
  const saves = [...japanResultsByTournament.values()].flatMap(edition =>
    edition.gameHighlights.flatMap(row => row.savePitcherId ? [
      [edition.games.find(game => game.id === row.gameId)?.localDate, row.savePitcherId],
    ] : []));
  expect(saves.sort()).toEqual([
    ["2023-03-11", "international:player:jawiki:4029818"],
    ["2023-03-21", "international:player:jawiki:5145471"],
    ["2023-11-17", "international:player:jawiki:2868818"],
    ["2024-11-16", "international:player:jawiki:4475539"],
    ["2024-11-17", "international:player:jawiki:3514754"],
    ["2026-03-07", "international:player:jawiki:4475539"],
    ["2026-03-08", "international:player:jawiki:4475539"],
  ]);
  const taisei = japanPlayerTournamentRecords("e54a630b-8f90-4856-80e2-1637acf225c2");
  expect(taisei.flatMap(row => row.highlights).filter(row => row.decision === "save")
    .map(row => [row.date, row.opponent]).sort()).toEqual([
    ["2024-11-16", "チャイニーズ・タイペイ"], ["2026-03-07", "韓国"], ["2026-03-08", "オーストラリア"],
  ]);
  expect(taisei.flatMap(row => row.highlights).some(row => row.date === "2023-03-20" && row.decision === "win")).toBe(true);
});

it("rejects saves credited to a winner, losing team, absent player, or known non-closer", () => {
  const apbc = japanResultsByTournament.get("international:tournament:apbc:2023")!;
  const win = apbc.gameHighlights[1]!;
  for (const savePitcherId of [win.winningPitcherId, "international:player:jawiki:4236478",
    "international:player:jawiki:4050017", "international:player:unknown"]) {
    expect(internationalTournamentEvidenceSchema.safeParse({ ...apbc, gameHighlights: [{ ...win, savePitcherId }] }).success).toBe(false);
  }
  const wbc = japanResultsByTournament.get("international:tournament:wbc:2026")!;
  const loss = wbc.gameHighlights.at(-1)!;
  expect(internationalTournamentEvidenceSchema.safeParse({ ...wbc,
    gameHighlights: [{ ...loss, savePitcherId: "international:player:jawiki:4475539" }] }).success).toBe(false);
  expect(internationalTournamentEvidenceSchema.safeParse({ ...wbc, participation: wbc.participation.filter(p =>
    !(p.kind === "appeared" && p.gameId === wbc.gameHighlights[1]!.gameId && p.playerId === wbc.gameHighlights[1]!.savePitcherId)) }).success).toBe(false);
});

const tournamentId = "international:tournament:apbc:2026";
const teamId = "international:team:jpn";
const opponentId = "international:team:test";
const source = { sourceRevisionId: "test-revision", sourceRecordId: "test-record" };
const game = { competition: "international", tournamentId, id: "international:game:test-final", round: "final",
  homeTeamId: null, awayTeamId: null, localDate: "2026-11-15", scheduledAt: null, timeZone: "Asia/Tokyo",
  status: "scheduled", result: null, source };
const selection = { competition: "international", tournamentId, teamId, playerId: "international:player:test-player",
  kind: "selected", date: null, source };
const verifiedAt = "2026-11-01T00:00:00.000Z";
const uncollected = { status: "uncollected" };
const testRevision = { id: source.sourceRevisionId, sourceId: "test-source", publisherId: "test-tournament-authority", version: "test-v1",
  url: "https://example.org/event", termsEvidenceUrl: "https://example.org/terms", verifiedAt,
  permissions: { acquisition: "approved", storage: "approved", transformation: "approved",
    webDisplay: "approved", androidDisplay: "approved", redistribution: "approved" } };
const edition = { tournamentId, editionRevision: 1, sources: [], identities: [], games: [], participation: [], corrections: [],
  coverage: { schedule: uncollected, results: uncollected, selections: uncollected,
    registrations: uncollected, appearances: uncollected, playerStats: uncollected } };
const final = { ...game, homeTeamId: teamId, awayTeamId: opponentId, status: "final", result: { homeRuns: 1, awayRuns: 0 } };
const canonicalPlayerId = "00000000-0000-4000-8000-000000000001";
const identifier = { method: "shared_player_identifier", authorityId: "test-identifier-authority", value: "test-stable-id" };
const canonicalSource = { ...testRevision, id: "test-canonical-revision", sourceId: "test-profile-source",
  publisherId: "test-independent-profile", url: "https://example.net/profile" };
const bridge = {
  league: "NPB", playerId: selection.playerId, canonicalPlayerId,
  evidence: {
    international: { ...source, publication: "original", subjectId: selection.playerId, documentSha256: "a".repeat(64), identifier },
    canonical: { sourceRevisionId: canonicalSource.id, sourceRecordId: "test-profile", publication: "original",
      subjectId: canonicalPlayerId, documentSha256: "b".repeat(64), identifier },
  },
  review: { result: "verified", reviewer: "fixture reviewer", reviewedAt: verifiedAt, rationale: "Independent source records cite the same authority-issued player ID" },
};

it("keeps official links out of tournament data admission", () => {
  expect(new Set(internationalOfficialTournaments.map(t => t.id)).size).toBe(internationalOfficialTournaments.length);
  expect(internationalTournamentSchema.safeParse({ ...internationalOfficialTournaments[0], year: 2027 }).success).toBe(false);
  expect(internationalTournamentEvidenceSchema.safeParse(edition).success).toBe(true);
  const coverage = { ...edition.coverage, schedule: { status: "partial", scope: { kind: "tournament" }, source } };
  const unlicensed = { ...testRevision, permissions: { ...testRevision.permissions, redistribution: "unverified" } };
  expect(internationalTournamentEvidenceSchema.safeParse({ ...edition, coverage, games: [game], sources: [unlicensed] }).success).toBe(false);
  expect(internationalTournamentEvidenceSchema.safeParse({ ...edition, coverage, games: [game], sources: [testRevision] }).success).toBe(true);
});

it("preserves unassigned finalists and date-only games without inventing outcomes", () => {
  expect(internationalGameSchema.parse(game)).toEqual(game);
  expect(internationalGameSchema.safeParse({ ...game, timeZone: "JST?" }).success).toBe(false);
  expect(internationalGameSchema.safeParse({ ...game, scheduledAt: "2026-11-15T19:00:00" }).success).toBe(false);
  expect(internationalGameSchema.safeParse({ ...game, scheduledAt: "unknown" }).success).toBe(false);
  expect(internationalGameSchema.safeParse({ ...game, scheduledAt: "2026-11-14T23:00:00Z" }).success).toBe(true);
  expect(internationalGameSchema.safeParse({ ...game, scheduledAt: "2026-11-15T23:00:00Z" }).success).toBe(false);
  const result = { homeRuns: 1, awayRuns: 0 };
  expect(internationalGameSchema.safeParse({ ...game, status: "final", result }).success).toBe(false);
  expect(internationalGameSchema.safeParse({ ...game, result }).success).toBe(false);
  expect(internationalGameSchema.safeParse({ ...game, homeTeamId: teamId, awayTeamId: teamId }).success).toBe(false);
});

it("allows an isolated NPB club opponent only in an international exhibition", () => {
  const club = "international:club:npb:dragons";
  const match = { ...final, homeTeamId: club, awayTeamId: teamId, round: "exhibition",
    tournamentId: "international:tournament:exhibition:2026:nagoya" };
  expect(internationalGameSchema.parse(match)).toEqual(match);
  for (const change of [
    { round: "pool" },
    { tournamentId: "international:tournament:wbc:2026" },
    { homeTeamId: "npb:team:dragons" },
    { awayTeamId: "international:club:npb:hawks" },
  ]) expect(internationalGameSchema.safeParse({ ...match, ...change }).success).toBe(false);
  expect(internationalParticipationSchema.safeParse({ ...selection, teamId: club }).success).toBe(false);
  expect(npbCompetitionScopeSchema.safeParse(match).success).toBe(false);
});

it("requires appearance evidence for a played game and keeps selection and registration separate", () => {
  const registered = { ...selection, kind: "registered" };
  const appeared = { ...selection, kind: "appeared", gameId: game.id };
  expect(internationalParticipationSchema.parse(selection).kind).toBe("selected");
  expect(internationalParticipationSchema.parse(registered).kind).toBe("registered");
  expect(internationalParticipationSchema.safeParse({ ...selection, kind: "appeared" }).success).toBe(false);
  const pending = { ...edition, sources: [testRevision], games: [game], participation: [selection, registered] };
  expect(internationalTournamentEvidenceSchema.safeParse(pending).success).toBe(true);
  expect(internationalTournamentEvidenceSchema.safeParse({ ...pending, participation: [appeared] }).success).toBe(false);
  expect(internationalTournamentEvidenceSchema.safeParse({ ...pending, games: [final], participation: [appeared] }).success).toBe(true);
  expect(internationalTournamentEvidenceSchema.safeParse({ ...pending, participation: [selection, selection] }).success).toBe(false);
});

it("requires an admitted pair of original publishers, matching identifiers and a verified decision", () => {
  const linked = { ...edition, sources: [testRevision, canonicalSource], identities: [bridge] };
  expect(internationalTournamentEvidenceSchema.parse(linked).identities[0]?.canonicalPlayerId).toBe(canonicalPlayerId);
  expect(internationalTournamentEvidenceSchema.safeParse({ ...linked, sources: [testRevision] }).success).toBe(false);
  expect(internationalTournamentEvidenceSchema.safeParse({ ...linked,
    sources: [testRevision, { ...canonicalSource, publisherId: testRevision.publisherId }] }).success).toBe(false);
  expect(internationalTournamentEvidenceSchema.safeParse({ ...linked,
    sources: [testRevision, { ...canonicalSource, url: testRevision.url }] }).success).toBe(false);
  for (const change of [
    { publication: "republication" },
    { documentSha256: bridge.evidence.international.documentSha256 },
    { identifier: { ...identifier, value: "unmatched-id" } },
    { identifier: { method: "name", value: "same-name" } },
    { subjectId: "00000000-0000-4000-8000-000000000002" },
  ]) {
    const evidence = { ...bridge.evidence, canonical: { ...bridge.evidence.canonical, ...change } };
    expect(internationalTournamentEvidenceSchema.safeParse({ ...linked, identities: [{ ...bridge, evidence }] }).success).toBe(false);
  }
  expect(internationalTournamentEvidenceSchema.safeParse({ ...linked,
    identities: [{ ...bridge, review: { ...bridge.review, result: "pending" } }] }).success).toBe(false);
  expect(internationalTournamentEvidenceSchema.safeParse({ ...linked,
    identities: [{ ...bridge, review: { ...bridge.review, reviewedAt: "2026-10-31T00:00:00Z" } }] }).success).toBe(false);
  const biographicalIdentifier = { method: "birth_date_and_affiliation", birthDate: "2000-01-01", affiliationId: "test-affiliation" };
  const evidence = { international: { ...bridge.evidence.international, identifier: biographicalIdentifier },
    canonical: { ...bridge.evidence.canonical, identifier: biographicalIdentifier } };
  expect(internationalTournamentEvidenceSchema.safeParse({ ...linked, identities: [{ ...bridge, evidence }] }).success).toBe(true);
});

it("requires a prior revision and admitted evidence for corrections", () => {
  const correction = { supersedesRevision: 1, recordedAt: verifiedAt, reason: "test correction", source };
  const corrected = { ...edition, editionRevision: 2, sources: [testRevision], corrections: [correction] };
  expect(internationalTournamentEvidenceSchema.safeParse(corrected).success).toBe(true);
  expect(internationalTournamentEvidenceSchema.safeParse({ ...corrected, editionRevision: 1 }).success).toBe(false);
});

const japan = { kind: "team", teamId };
const complete = (unit: string, expectedIds: string[]) => ({ status: "complete", scope: japan, unit, source,
  population: { ...source, sourceRecordId: "test-population", teamIds: [teamId] },
  expectedIds, expectedCount: expectedIds.length, collectedCount: expectedIds.length });

it("matches the exact admitted coverage inventory for one team or the entire tournament", () => {
  const otherFinal = { ...final, id: "international:game:test-other", homeTeamId: "international:team:another" };
  const results = complete("final_game", [final.id]);
  const snapshot = { ...edition, sources: [testRevision], games: [final, otherFinal] };
  const parse = (claim: object) => internationalTournamentEvidenceSchema.safeParse({ ...snapshot,
    coverage: { ...edition.coverage, results: claim } }).success;
  expect(parse(results)).toBe(true);
  expect(parse({ ...results, expectedIds: [otherFinal.id] })).toBe(false);
  expect(parse({ ...results, collectedCount: 2 })).toBe(false);
  expect(parse({ ...results, expectedIds: [final.id, final.id] })).toBe(false);
  expect(parse({ ...results, population: { ...results.population, sourceRevisionId: "missing" } })).toBe(false);
  expect(parse({ ...results, scope: { kind: "tournament" } })).toBe(false);
  const tournamentResults = { ...complete("final_game", [final.id, otherFinal.id]), scope: { kind: "tournament" },
    population: { ...source, teamIds: [teamId, opponentId, otherFinal.homeTeamId] } };
  expect(parse(tournamentResults)).toBe(true);
  expect(parse({ ...tournamentResults, population: { ...source, teamIds: [teamId, opponentId] } })).toBe(false);
});

it("keeps schedule, final results, roster, game appearances and player stats as separate coverage units", () => {
  const fixture = { ...game, homeTeamId: teamId, awayTeamId: opponentId };
  const selected = complete("selected_player", [`${teamId}|${selection.playerId}`]);
  const appeared = { ...selection, kind: "appeared", gameId: final.id };
  const appearances = complete("player_game_appearance", [`${final.id}|${teamId}|${selection.playerId}`]);
  const snapshot = { ...edition, sources: [testRevision], games: [fixture], participation: [selection] };
  const parse = (claim: object, data: object = snapshot) => internationalTournamentEvidenceSchema.safeParse({ ...data,
    coverage: { ...edition.coverage, ...claim } }).success;
  const schedule = complete("scheduled_game", [fixture.id]);
  expect(parse({ schedule, selections: selected })).toBe(true);
  expect(parse({ results: { ...schedule, unit: "final_game" } })).toBe(false);
  expect(parse({ results: schedule }, { ...snapshot, games: [final] })).toBe(false);
  expect(parse({ registrations: { ...selected, unit: "registered_player" } })).toBe(false);
  expect(parse({ appearances }, { ...snapshot, games: [final] })).toBe(false);
  expect(parse({ appearances }, { ...snapshot, games: [{ ...fixture, status: "in_progress" }], participation: [appeared] })).toBe(false);
  expect(parse({ appearances }, { ...snapshot, games: [final], participation: [appeared] })).toBe(true);
  expect(parse({ playerStats: appearances }, { ...snapshot, games: [final], participation: [appeared] })).toBe(false);
});

it("keeps international games out of existing NPB scopes, indexes, domestic Facts and MVP input", () => {
  const { index, game: domesticGame } = mvpFixture();
  expect(gameDateIndexSchema.parse(index)).toEqual(index);
  const foreignRow = { ...index.games[0], gameId: game.id };
  expect(gameDateIndexSchema.safeParse({ ...index, games: [foreignRow] }).success).toBe(false);
  expect(npbCompetitionScopeSchema.safeParse({ league: "NPB", season: 2026, temporalScope: "saved_current", competition: "international", stage: null }).success).toBe(false);
  expect(playerGameBattingSchema.safeParse(selection).success).toBe(false);
  expect(playerGamePitchingSchema.safeParse(selection).success).toBe(false);
  expect(savedGameMvpInputs(index, [domesticGame])).toHaveLength(1);
  expect(savedGameMvpInputs(index, [{ ...domesticGame, gameId: game.id }])).toEqual([]);
});

it("preserves the four APBC 2023 final results and admits independently reconciled pitching outs", () => {
  const apbc = japanResultsByTournament.get("international:tournament:apbc:2023")!;
  expect(apbc.games.map(row => [row.localDate, row.awayTeamId, row.result?.awayRuns, row.homeTeamId, row.result?.homeRuns, row.round]))
    .toEqual([
      ["2023-11-16", "international:team:jpn", 4, "international:team:tpe", 0, "pool"],
      ["2023-11-17", "international:team:kor", 1, "international:team:jpn", 2, "pool"],
      ["2023-11-18", "international:team:jpn", 10, "international:team:aus", 0, "pool"],
      ["2023-11-19", "international:team:kor", 3, "international:team:jpn", 4, "final"],
    ]);
  for (const row of apbc.games) {
    expect(row).toMatchObject({ competition: "international", status: "final", scheduledAt: null, timeZone: "Asia/Tokyo",
      source: { sourceRevisionId: "111760584" } });
  }
  expect(apbc.sources).toContainEqual(expect.objectContaining({
    sourceId: "jawiki", url: "https://ja.wikipedia.org/w/index.php?oldid=111760584",
  }));
  expect(apbc.editionRevision).toBe(5);
  expect(apbc.coverage).toMatchObject({
    results: { status: "partial", scope: { kind: "team", teamId: "international:team:jpn" } },
    schedule: { status: "uncollected" }, appearances: { status: "partial" }, playerStats: { status: "uncollected" },
    selections: { status: "partial", source: { sourceRevisionId: "111407169" } }, registrations: { status: "uncollected" },
  });
  expect(apbc.gamePitching.map(game => game.teamOuts)).toEqual([27, 27, 24, 30]);
  expect(apbc.gamePitching.map(game => game.pitchers.map(pitcher => pitcher.outs))).toEqual([
    [14, 1, 6, 3, 3], [21, 3, 3], [15, 5, 1, 3], [12, 9, 3, 3, 3],
  ]);
  const appearances=apbc.participation.filter(row => row.kind === "appeared");
  const selections=apbc.participation.filter(row => row.kind === "selected");
  expect(selections).toHaveLength(26);
  expect(selections.filter(row => row.date === "2023-11-06")).toEqual([expect.objectContaining({ playerId: "international:player:jawiki:3886550" })]);
  expect(selections.some(row => row.playerId === "international:player:jawiki:4029832")).toBe(false);
  expect(apbc.games.map(game => appearances.filter(row => row.gameId === game.id).length)).toEqual([14, 12, 14, 14]);
  expect(new Set(appearances.map(row => row.playerId))).toEqual(new Set(selections.map(row => row.playerId)));
  expect(apbc.gameHighlights.map(row => row.homeRuns.length)).toEqual([1, 1, 0, 1]);
  expect(apbc.gameHighlights[2]?.noHomeRuns).toBe(true);
  const gameHighlights=apbc.gameHighlights.map(row => ({ ...row, noHomeRuns: undefined }));
  expect(internationalTournamentEvidenceSchema.safeParse({ ...apbc, gameHighlights }).success).toBe(false);
  expect(apbc.tournamentMvp?.playerId).toBe("international:player:jawiki:4741578");
  expect(apbc.identities).toHaveLength(23);
  expect(apbc.identities.some(row =>
    ["international:player:jawiki:3508043", "international:player:jawiki:4283150"].includes(row.playerId))).toBe(false);
  expect(japanGameAppearances("d1a2f152-f77d-4bc8-8f56-73c60e395458")).toContainEqual({
    tournamentId: apbc.tournamentId, confirmedGames: 3,
  });
  expect(japanGameAppearances("1581526b-5601-4a6b-8b4e-021709be1e47")).toContainEqual({
    tournamentId: apbc.tournamentId, confirmedGames: 4,
  });
  expect(japanPlayerTournamentStats("d1a2f152-f77d-4bc8-8f56-73c60e395458").some(row => row.tournamentId === apbc.tournamentId)).toBe(false);
  expect(internationalTournamentEvidenceSchema.safeParse({ ...apbc,
    participation: apbc.participation.filter(row => row !== appearances[0]) }).success)
    .toBe(false);
});

it("admits separate WBC batting and pitching totals, with exact counts and missing values preserved", () => {
  const wbc = japanResultsByTournament.get("international:tournament:wbc:2023")!;
  const batting = wbc.playerStats.filter(row => row.role === "batting");
  const pitching = wbc.playerStats.filter(row => row.role === "pitching");
  expect(batting).toHaveLength(16);
  expect(pitching).toHaveLength(14);
  expect(batting.reduce((totals, row) => [totals[0]! + row.atBats, totals[1]! + row.hits,
    totals[2]! + row.homeRuns, totals[3]! + row.runsBattedIn], [0, 0, 0, 0])).toEqual([221, 66, 9, 55]);
  expect(pitching.reduce((total, row) => total + row.outs, 0)).toBe(189);
  expect(pitching.find(row => row.name === "髙橋宏斗")?.strikeouts).toBeNull();
  expect(pitching.find(row => row.name === "大谷翔平")?.playerId).toBe(batting.find(row => row.name === "大谷翔平")?.playerId);
  expect(wbc.participation.filter(row => row.kind === "appeared")).toHaveLength(100);
  expect(wbc.participation.every(row => row.source.sourceRevisionId === "109739294")).toBe(true);
  expect(wbc.games.map(game => wbc.participation.filter(row => row.kind === "appeared" && row.gameId === game.id).length))
    .toEqual([13, 15, 13, 15, 14, 15, 15]);
  expect(wbc.editionRevision).toBe(8);
  expect(wbc.identities).toHaveLength(19);
  const replacement = "58b96c2b-a45b-456f-88b1-cd921350998b";
  expect(wbc.identities.find(row => row.canonicalPlayerId === replacement)).toMatchObject({
    playerId: "international:player:jawiki:3609119",
    evidence: {
      international: { identifier: { value: "33335134" }, sourceRevisionId: "jawiki:player:111764575" },
      canonical: { sourceRecordId: npbProfileIdentities.find(row => row.playerId === replacement)?.chadwick?.uuid },
    },
  });
  expect(japanPlayerTournamentRecords(replacement)).toMatchObject([
    { tournamentId: wbc.tournamentId, selected: true, confirmedGames: 0, stats: [], highlights: [] },
  ]);
  expect(wbc.identities.some(row => row.playerId === "international:player:jawiki:5145471")).toBe(false);
  expect(wbc.coverage.appearances.status).toBe("partial");

  const row = batting[0]!;
  for (const change of [
    { playerStats: [...wbc.playerStats, row] },
    { playerStats: [{ ...row, gamesPlayed: 8 }] },
    { playerStats: [{ ...row, hits: row.atBats + 1 }] },
    { playerStats: [{ ...row, tournamentId }] },
    { playerStats: [{ ...row, teamId: opponentId }] },
    { playerStats: [{ ...row, source: { ...row.source, sourceRevisionId: "unverified" } }] },
    { coverage: { ...wbc.coverage, playerStats: uncollected } },
  ]) expect(internationalTournamentEvidenceSchema.safeParse({ ...wbc, ...change }).success).toBe(false);
});

it("admits the verified Japanese award selections separately from stats and coverage", () => {
  const apbc = japanResultsByTournament.get("international:tournament:apbc:2023")!;
  const wbc = japanResultsByTournament.get("international:tournament:wbc:2023")!;
  const recentWbc = japanResultsByTournament.get("international:tournament:wbc:2026")!;
  const premier = japanResultsByTournament.get("international:tournament:premier12:2024")!;
  expect([apbc, wbc, recentWbc, premier].map(edition => edition.allTournamentTeam.length)).toEqual([5, 3, 1, 3]);
  expect(wbc.tournamentMvp?.playerId).toBe("international:player:jawiki:5145471");
  expect(wbc.allTournamentTeam.filter(row => row.playerId === wbc.tournamentMvp?.playerId).map(row => row.position))
    .toEqual(["pitcher", "designated_hitter"]);
  expect(recentWbc.allTournamentTeam.map(row => [row.playerId, row.position]))
    .toEqual([["international:player:jawiki:5145471", "designated_hitter"]]);
  expect(recentWbc.coverage.playerStats.status).toBe("uncollected");
  expect(japanResultsByTournament.get("international:tournament:apbc:2026")?.allTournamentTeam).toEqual([]);

  const award = recentWbc.allTournamentTeam[0]!;
  for (const entries of [
    [award, award],
    [{ ...award, source: { ...award.source, sourceRevisionId: "unadmitted" } }],
    [{ ...award, playerId: "international:player:unverified" }],
    [{ ...award, teamId: opponentId }],
  ]) expect(internationalTournamentEvidenceSchema.safeParse({ ...recentWbc, allTournamentTeam: entries }).success).toBe(false);
  expect(internationalTournamentEvidenceSchema.safeParse({ ...recentWbc,
    participation: recentWbc.participation.filter(row => row.kind !== "appeared" || row.playerId !== award.playerId),
  }).success).toBe(false);
});

it("groups Japan records by the same canonical player and keeps awards, appearance and totals separate", () => {
  const kadowaki = japanPlayerTournamentRecords("1581526b-5601-4a6b-8b4e-021709be1e47");
  expect(kadowaki.find(row => row.tournamentId === "international:tournament:apbc:2023")).toMatchObject({
    selected: true, confirmedGames: 4, stats: [], mvp: true, awards: [{ position: "second_base" }],
  });
  const shimizu = japanPlayerTournamentRecords("64c9071f-f9df-4227-afb5-faee4fc73d0d");
  expect(shimizu.find(row => row.tournamentId === "international:tournament:premier12:2024")).toMatchObject({
    selected: true, confirmedGames: 4, stats: [{ role: "pitching" }], mvp: false, awards: [],
  });
  expect(japanPlayerTournamentRecords("international:player:jawiki:5145471")).toEqual([]);
});

it("keeps the WBC selection snapshot separate from game appearances and registration", () => {
  const id = "international:tournament:wbc:2026";
  const wbc = japanResultsByTournament.get(id)!;
  const roster = japanSelectionsByTournament.get(id)!;
  expect(roster.players).toHaveLength(30);
  expect(new Set(roster.players.map(player => player.id)).size).toBe(30);
  expect(roster.players).toContainEqual(expect.objectContaining({ name: "金丸夢斗", date: "2026-02-26" }));
  expect(roster.players).toContainEqual(expect.objectContaining({ name: "大谷翔平", position: "指名打者" }));
  expect(roster.players.map(player => player.name)).not.toContain("松井裕樹");
  expect(wbc.games).toHaveLength(5);
  expect(wbc.editionRevision).toBe(9);
  expect(wbc.participation.filter(player => player.kind === "selected")).toHaveLength(30);
  expect(wbc.participation.filter(player => player.kind === "registered")).toEqual([]);
  expect(wbc.coverage.registrations.status).toBe("uncollected");
  expect(wbc.coverage.appearances.status).toBe("partial");
  expect(wbc.playerStats).toEqual([]);
  expect(wbc.identities).toHaveLength(22);
  expect(japanResultsByTournament.has("international:tournament:exhibition:2027:taipei")).toBe(false);
});

it("links independently matched WBC 2026 participants to the existing NPB Directory", () => {
  const id = "international:tournament:wbc:2026";
  const edition = japanResultsByTournament.get(id)!;
  const appeared = new Set(edition.participation.filter(row => row.kind === "appeared").map(row => row.playerId));
  expect(appeared.size).toBe(30);
  expect(new Set(edition.identities.map(row => row.playerId))).toEqual(new Set(
    [1610194, 2231674, 2459898, 2959833, 3103993, 3327162, 3514754, 3520387, 3692477, 3700545, 3858983,
      4029818, 4037204, 4237419, 4237529, 4240485, 4251765, 4463322, 4475539, 4490620, 4667614, 4977707]
      .map(pageId => `international:player:jawiki:${pageId}`),
  ));
  for (const row of edition.identities) {
    expect(appeared.has(row.playerId)).toBe(true);
    const existing = npbProfileIdentities.find(player => player.playerId === row.canonicalPlayerId);
    expect(existing?.verificationStatus).toBe("source_verified");
    expect(row.evidence.international.identifier).toMatchObject({ value: existing?.npbId });
    expect(row.evidence.canonical.sourceRecordId).toBe(existing?.chadwick?.uuid);
  }
  expect(japanGameAppearances("7bbeda89-5b15-4e15-90d7-3c862c9a30b9")).toEqual([
    { tournamentId, confirmedGames: 1 }, { tournamentId: id, confirmedGames: 1 },
  ]);
});

it("reopens WBC from the five additional NPB profiles with the same dates as the tournament", () => {
  const id = "international:tournament:wbc:2026";
  const expected = [
    ["0849d339-1434-46b4-9382-a748c1c797a0", 3], ["87a6fa52-0973-4575-940d-b89bee5cdf13", 1],
    ["2d760a27-b58a-47a5-80df-6b0aa3571ef5", 2], ["a1ca7cac-f9be-4993-a78c-bcd1e1ae3399", 2],
    ["feb0d3d8-adc6-4da3-91b8-bac1c5d12cac", 1],
  ] as const;
  for (const [playerId, confirmedGames] of expected) {
    expect(japanGameAppearances(playerId)).toContainEqual({ tournamentId: id, confirmedGames });
  }
});

it("combines the five WBC lineups and batteries with prior highlights while retaining the local game date", () => {
  const edition = japanResultsByTournament.get("international:tournament:wbc:2026")!;
  const appeared = edition.participation.filter(row => row.kind === "appeared");
  expect(appeared).toHaveLength(73);
  expect(new Set(appeared.map(row => `${row.gameId}|${row.playerId}`)).size).toBe(73);
  expect(appeared.filter(row => row.source.sourceRevisionId === wbc2026LineupRevision)).toHaveLength(59);
  expect(edition.games.map(game => appeared.filter(row => row.gameId === game.id).length)).toEqual([15, 15, 14, 13, 16]);
  const quarterfinal = edition.games.find(game => game.round === "quarterfinal")!;
  const catcher = appeared.find(row => row.gameId === quarterfinal.id && row.playerId === "international:player:jawiki:2959833");
  expect(catcher).toMatchObject({ date: "2026-03-14", source: { sourceRevisionId: wbc2026LineupRevision } });
  expect(edition.coverage.appearances.status).toBe("partial");
  expect(japanGameAppearances("92a02594-a4f7-498c-bb83-8a41855b4645")).toContainEqual({
    tournamentId: edition.tournamentId, confirmedGames: 2,
  });
});

it("admits WBC Japan home runs and only the pitcher decision supported by each final score", () => {
  const wbc = japanResultsByTournament.get("international:tournament:wbc:2026")!;
  const quarterfinal = wbc.gameHighlights[4]!;
  expect(wbc.gameHighlights.map(row => row.homeRuns.reduce((sum, event) => sum + event.count, 0))).toEqual([1, 4, 1, 2, 2]);
  expect(wbc.gameHighlights.slice(0, 4).map(row => row.winningPitcherId))
    .toEqual([3610515, 3692477, 4463322, 4977707].map(id => `international:player:jawiki:${id}`));
  expect(quarterfinal).toMatchObject({ losingPitcherId: "international:player:jawiki:4237529",
    source: { sourceRevisionId: "1378823437" } });
  expect(quarterfinal.winningPitcherId).toBeUndefined();
  expect(wbc.games[4]).toMatchObject({ localDate: "2026-03-14", timeZone: "America/New_York", result: { homeRuns: 5, awayRuns: 8 } });
  expect(wbc.coverage.gameHighlights.status).toBe("partial");
  expect(wbc.coverage.playerStats.status).toBe("uncollected");
  expect(wbc.coverage.appearances.status).toBe("partial");
  for (const invalid of [
    { ...quarterfinal, losingPitcherId: undefined, winningPitcherId: quarterfinal.losingPitcherId },
    { ...quarterfinal, winningPitcherId: quarterfinal.losingPitcherId },
    { ...quarterfinal, losingPitcherId: "international:player:unrecorded" },
    { ...quarterfinal, losingPitcherId: undefined },
    { ...quarterfinal, gameId: wbc.games[0]!.id },
  ]) expect(internationalTournamentEvidenceSchema.safeParse({ ...wbc, gameHighlights: [invalid] }).success).toBe(false);
});

it.each([
  ["international:tournament:apbc:2026", 9],
  ["international:tournament:wbc:2026", 11],
])("preserves game appearances supported by a home run or decision in %s", (id, playerCount) => {
  const snapshot = japanResultsByTournament.get(id)!;
  const appearances = snapshot.participation.filter(record => record.kind === "appeared")
    .filter(record => snapshot.gameHighlights.some(highlight => highlight.source.sourceRevisionId === record.source.sourceRevisionId));
  expect(appearances).toHaveLength(14);
  expect(new Set(appearances.map(row => row.playerId)).size).toBe(playerCount);
  for (const row of appearances) {
    const game = snapshot.games.find(game => game.id === row.gameId)!;
    const highlights = snapshot.gameHighlights.find(record => record.gameId === row.gameId)!;
    expect(row.date).toBe(game.localDate);
    expect(row.source).toEqual(highlights.source);
    expect([highlights.winningPitcherId, highlights.losingPitcherId, ...highlights.homeRuns.map(h => h.playerId)]).toContain(row.playerId);
  }
  // An appearance derived from highlights cannot establish roster identity for those same highlights.
  expect(internationalTournamentEvidenceSchema.safeParse({ ...snapshot, participation: appearances }).success).toBe(false);
});

it("admits Premier12 Japan totals with the final included and preserves the evidence scope", () => {
  const premier = japanResultsByTournament.get("international:tournament:premier12:2024")!;
  const batting = premier.playerStats.filter(row => row.role === "batting");
  const pitching = premier.playerStats.filter(row => row.role === "pitching");
  expect(premier.games).toHaveLength(9);
  expect(premier.editionRevision).toBe(7);
  expect(batting).toHaveLength(15);
  expect(pitching).toHaveLength(13);
  expect(batting.reduce((sum, row) => sum + row.atBats, 0)).toBe(302);
  expect(batting.reduce((sum, row) => sum + row.hits, 0)).toBe(90);
  expect(pitching.reduce((sum, row) => sum + row.outs, 0)).toBe(243);
  expect(pitching.reduce((sum, row) => sum + (row.strikeouts ?? 0), 0)).toBe(113);
  expect(batting.find(row => row.name === "森下翔太")).toMatchObject({
    gamesPlayed: 9, atBats: 28, hits: 10, homeRuns: 1, runsBattedIn: 9, playerId: "international:player:jawiki:4037204",
  });
  expect(pitching.find(row => row.name === "藤平尚真")).toMatchObject({
    gamesPlayed: 6, outs: 18, earnedRuns: 0, strikeouts: 12, playerId: "international:player:jawiki:3514754",
  });
  expect(premier.playerStats.every(row => row.source.sourceRevisionId === "111780580")).toBe(true);
  expect(premier.coverage.playerStats).toMatchObject({ status: "partial", scope: { kind: "team", teamId: "international:team:jpn" } });
  expect(premier.coverage.appearances.status).toBe("partial");
  expect(premier.participation.filter(row => row.kind === "appeared")).toHaveLength(124);
  expect(premier.participation.every(row => row.source.sourceRevisionId === "111780580")).toBe(true);
  expect(premier.games.map(game => premier.participation.filter(row => row.kind === "appeared" && row.gameId === game.id).length))
    .toEqual([14, 13, 13, 14, 15, 14, 15, 13, 13]);
  expect(premier.coverage.selections.status).toBe("partial");
  expect(premier.coverage.registrations.status).toBe("uncollected");
  for (const stat of premier.playerStats) {
    const recorded = premier.participation.filter(row => row.kind === "appeared" && row.playerId === stat.playerId).length;
    expect(recorded).toBeGreaterThan(0);
    expect(recorded).toBeLessThanOrEqual(stat.gamesPlayed);
    if (stat.role === "pitching") expect(recorded).toBe(stat.gamesPlayed);
  }
  expect(premier.identities).toHaveLength(28);
  expect(premier.corrections).toMatchObject([{ supersedesRevision: 2,
    source: { sourceRevisionId: "111780580", sourceRecordId: "投手成績/清水達也 (投手)" } }]);
  expect(premier.playerStats.some(row => row.playerId === "international:player:jawiki:3750787")).toBe(false);
});

it.each([
  ["wbc:2023", 30, [1, 1, 1, 1, 2, 1, 2]],
  ["premier12:2024", 28, [0, 1, 1, 0, 0, 2, 2, 1, 0]],
] as const)("checks %s decisions, confirmed zeros and every batter against separate records", (key, count, totals) => {
  const id = "international:tournament:" + key;
  const edition = japanResultsByTournament.get(id)!;
  const roster = japanSelectionsByTournament.get(id)!.players;
  expect(new Set(roster.map(row => row.id)).size).toBe(count);
  expect(roster.every(row => !!row.name)).toBe(true);
  expect(edition.participation.filter(row => row.kind === "selected")).toHaveLength(count);
  expect(edition.coverage.selections.status).toBe("partial");
  expect(edition.coverage.registrations.status).toBe("uncollected");
  expect(edition.coverage.gameHighlights.status).toBe("partial");
  expect(edition.gameHighlights.map(row => row.gameId)).toEqual(edition.games.map(game => game.id));
  const appearances = edition.participation.filter(row => row.kind === "appeared");
  expect(internationalTournamentEvidenceSchema.safeParse({ ...edition, participation: appearances }).success).toBe(false);
  const homeRuns = new Map<string, number>();
  for (const [i, game] of edition.gameHighlights.entries()) {
    expect(game.homeRuns.reduce((n, hit) => n + hit.count, 0)).toBe(totals[i]);
    expect(!!game.noHomeRuns).toBe(totals[i] === 0);
    const pitcher = game.winningPitcherId ?? game.losingPitcherId;
    expect(edition.playerStats.some(row => row.role === "pitching" && row.playerId === pitcher)).toBe(true);
    for (const hit of game.homeRuns) {
      expect(edition.playerStats.some(row => row.role === "batting" && row.playerId === hit.playerId)).toBe(true);
      homeRuns.set(hit.playerId, (homeRuns.get(hit.playerId) ?? 0) + hit.count);
    }
  }
  for (const row of edition.playerStats) if (row.role === "batting") expect(homeRuns.get(row.playerId) ?? 0).toBe(row.homeRuns);
  if (key === "wbc:2023") {
    const replacement = roster.find(row => row.name === "山﨑颯一郎")!;
    expect(replacement.date).toBe("2023-03-14");
    expect(appearances.some(row => row.playerId === replacement.id)).toBe(false);
  }
});

it("keeps WBC 2023 appearance dates, tournament totals and domestic identities independent", () => {
  const id = "international:tournament:wbc:2023";
  const edition = japanResultsByTournament.get(id)!;
  const byPlayer = new Map<string, Set<string>>();
  for (const record of edition.participation) {
    if (record.kind !== "appeared") continue;
    const games = byPlayer.get(record.playerId) ?? new Set<string>();
    expect(games.has(record.date!)).toBe(false);
    games.add(record.date!);
    byPlayer.set(record.playerId, games);
  }
  expect(byPlayer.size).toBe(27);
  expect(byPlayer.get("international:player:jawiki:4240485")).toEqual(new Set(["2023-03-09", "2023-03-10", "2023-03-11", "2023-03-16"]));
  expect(byPlayer.get("international:player:jawiki:5145471")?.size).toBe(7);
  for (const row of edition.playerStats) {
    if (row.role === "pitching" && row.playerId !== "international:player:jawiki:5145471") {
      expect(byPlayer.get(row.playerId)?.size).toBe(row.gamesPlayed);
    }
  }
  const linked = edition.identities.filter(row => byPlayer.has(row.playerId));
  expect(linked).toHaveLength(16);
  expect(linked.some(row => row.playerId === "international:player:jawiki:5145471")).toBe(false);
  for (const identity of linked) {
    const stats = edition.playerStats.filter(row => row.playerId === identity.playerId);
    expect(japanPlayerTournamentStats(identity.canonicalPlayerId).filter(row => row.tournamentId === id)).toEqual(stats);
    const record = japanGameAppearances(identity.canonicalPlayerId).find(row => row.tournamentId === id);
    expect(record?.confirmedGames).toBe(byPlayer.get(identity.playerId)?.size);
  }
});

it("keeps the corrected Shimizu identity tied to the verified pitcher and preserves his zero earned runs", () => {
  const [stats] = japanPlayerTournamentStats("64c9071f-f9df-4227-afb5-faee4fc73d0d");
  expect(stats).toMatchObject({ tournamentId: "international:tournament:premier12:2024",
    playerId: "international:player:jawiki:3750723", role: "pitching", gamesPlayed: 4, outs: 12, earnedRuns: 0, strikeouts: 6 });
  expect(japanPlayerTournamentStats("unknown-player")).toEqual([]);
});

it("admits APBC home runs and winning pitchers independently of full player statistics", () => {
  const apbc = japanResultsByTournament.get(tournamentId)!;
  const highlights = apbc.gameHighlights;
  expect(highlights.map(row => row.homeRuns.reduce((sum, event) => sum + event.count, 0))).toEqual([3, 4, 3, 2]);
  expect(highlights.map(row => row.winningPitcherId)).toEqual([4977707, 4847158, 4847462, 4251765].map(pageId => `international:player:jawiki:${pageId}`));
  expect(apbc.tournamentMvp?.playerId).toBe("international:player:jawiki:4980856");
  expect(apbc.coverage.gameHighlights.status).toBe("partial");
  expect(apbc.coverage.playerStats.status).toBe("uncollected");
  expect(apbc.coverage.appearances.status).toBe("partial");
  const pending = { ...apbc.games[0]!, status: "scheduled", result: null };
  const first = highlights[0]!;
  for (const change of [
    { gameHighlights: [first, first] },
    { coverage: { ...apbc.coverage, gameHighlights: uncollected } },
    { gameHighlights: [{ ...first, source: { ...first.source, sourceRevisionId: "unknown" } }] },
    { gameHighlights: [{ ...first, teamId: opponentId }] },
    { gameHighlights: [{ ...first, winningPitcherId: "international:player:unknown" }] },
    { gameHighlights: [{ ...first, homeRuns: [{ ...first.homeRuns[0]!, count: 6 }] }] },
    { gameHighlights: [{ ...first, homeRuns: [first.homeRuns[0], first.homeRuns[0]] }] },
    { games: [pending, ...apbc.games.slice(1)] },
    { tournamentMvp: { ...apbc.tournamentMvp!, playerId: "international:player:unknown" } },
  ]) expect(internationalTournamentEvidenceSchema.safeParse({ ...apbc, ...change }).success).toBe(false);
});

it("links APBC 2026 selections independently without promoting selection to registration or appearance", () => {
  const apbc = japanResultsByTournament.get(tournamentId)!;
  const appeared = new Set(apbc.participation.filter(row => row.kind === "appeared").map(row => row.playerId));
  expect(appeared.size).toBe(20);
  const selected = apbc.participation.filter(row => row.kind === "selected").map(row => row.playerId);
  expect(apbc.editionRevision).toBe(7);
  expect(selected).toHaveLength(28);
  expect(new Set(apbc.identities.map(row => row.playerId))).toEqual(new Set(selected));
  expect(apbc.coverage.registrations.status).toBe("uncollected");
  expect(apbc.coverage.selections.status).toBe("partial");
  for (const row of apbc.identities) {
    expect(row.league).toBe("NPB");
    const existing = npbProfileIdentities.find(player => player.playerId === row.canonicalPlayerId);
    expect(existing?.verificationStatus).toBe("source_verified");
    expect(row.evidence.canonical.identifier).toEqual({
      method: "shared_player_identifier", authorityId: "npb", value: existing?.npbId,
    });
    expect(row.evidence.canonical.sourceRecordId).toBe(existing?.chadwick?.uuid);
    const [first, second] = [row.evidence.international, row.evidence.canonical].map(
      evidence => apbc.sources.find(source => source.id === evidence.sourceRevisionId)?.publisherId);
    expect([first, second]).toEqual(["japanese-wikipedia", "chadwick-bureau"]);
    const confirmedGames = apbc.participation.filter(record => record.kind === "appeared" && record.playerId === row.playerId).length;
    expect(japanPlayerTournamentRecords(row.canonicalPlayerId).find(record => record.tournamentId === tournamentId))
      .toMatchObject({ selected: true, confirmedGames });
    expect(japanGameAppearances(row.canonicalPlayerId).filter(record => record.tournamentId === tournamentId))
      .toEqual(appeared.has(row.playerId) ? [{ tournamentId, confirmedGames }] : []);
  }
  expect(japanGameAppearances("6c571e31-d07d-4cb5-9c1c-a9ea83a653e5")).toEqual([{ tournamentId, confirmedGames: 1 }]);
  expect(apbc.participation.map(row => [row.playerId, row.kind])).toContainEqual(["international:player:jawiki:4989618", "selected"]);
  expect(japanGameAppearances("fe036654-2cac-480e-b2ef-80f2cb2fb479")).toEqual([]);
  expect(apbc.playerStats).toEqual([]);
  expect(apbc.coverage.appearances.status).toBe("partial");
});

it("admits APBC pitching and catching appearances from four reviewed batteries without duplicating highlights", () => {
  const apbc = japanResultsByTournament.get(tournamentId)!;
  const appearances = apbc.participation.filter(row => row.kind === "appeared");
  const additions = appearances.filter(row => row.source.sourceRevisionId === apbc2026BatteryRevision);
  expect(appearances).toHaveLength(31);
  expect(new Set(appearances.map(row => row.playerId)).size).toBe(20);
  expect(additions).toHaveLength(17);
  expect(new Set(appearances.map(row => `${row.gameId}|${row.playerId}`)).size).toBe(31);
  expect(apbc2026Batteries.map(row => row.pitchers.length)).toEqual([3, 6, 4, 3]);
  expect(apbc2026Batteries.map(row => row.catchers.length)).toEqual([2, 1, 2, 1]);
  const roster = japanSelectionsByTournament.get(tournamentId)!.players;
  for (const battery of apbc2026Batteries) {
    const playerId = (pageId: number) => `international:player:jawiki:${pageId}`;
    for (const [ids, position] of [[battery.pitchers.map(([id]) => id), "投手"], [battery.catchers, "捕手"]] as const) {
      for (const id of ids) {
        expect(roster.find(row => row.id === playerId(id))?.position).toBe(position);
        expect(appearances.some(row => row.playerId === playerId(id) && row.date === battery.date)).toBe(true);
      }
    }
  }
  // 中森俊介 entered on 11/13 and recorded no outs; that still counts as appearing.
  expect(additions).toContainEqual(expect.objectContaining({
    playerId: "international:player:jawiki:4274936", date: "2026-11-13",
  }));
  expect(apbc.coverage).toMatchObject({
    appearances: { status: "partial" }, registrations: { status: "uncollected" }, playerStats: { status: "uncollected" },
  });
});

it("admits APBC innings for the four completed Japanese games, including a zero-out outing", () => {
  const apbc = japanResultsByTournament.get(tournamentId)!;
  expect(apbc.gamePitching.map(game => game.teamOuts)).toEqual([27, 27, 21, 27]);
  expect(apbc.gamePitching.flatMap(game => game.pitchers)).toHaveLength(16);
  expect(new Set(apbc.gamePitching.flatMap(game => game.pitchers.map(row => row.playerId))).size).toBe(13);
  expect(apbc.gamePitching[1]!.pitchers).toContainEqual({ playerId: "international:player:jawiki:4274936", outs: 0 });
  expect(apbc.gamePitching[2]!.pitchers).toContainEqual({ playerId: "international:player:jawiki:4832529", outs: 12 });
  expect(apbc.coverage.playerStats.status).toBe("uncollected");
  expect(apbc.coverage.appearances.status).toBe("partial");
  for (const [id, edition] of japanResultsByTournament) {
    if (id !== tournamentId && id !== "international:tournament:apbc:2023") expect(edition.gamePitching).toEqual([]);
  }
  const game = apbc.gamePitching[0]!;
  const pitcher = game.pitchers[0]!;
  for (const gamePitching of [
    [game, game],
    [{ ...game, teamOuts: 26 }],
    [{ ...game, teamOutsSource: game.source }],
    [{ ...game, teamOutsSource: { ...game.teamOutsSource, sourceRevisionId: "unapproved" } }],
    [{ ...game, pitchers: [pitcher, pitcher, ...game.pitchers.slice(1)], teamOuts: game.teamOuts + pitcher.outs }],
    [{ ...game, pitchers: [{ ...pitcher, playerId: "international:player:jawiki:4832529" }, ...game.pitchers.slice(1)] }],
    [{ ...game, pitchers: [{ ...pitcher, outs: null }, ...game.pitchers.slice(1)] }],
    [{ ...game, teamId: "international:team:aus" }],
  ]) expect(internationalTournamentEvidenceSchema.safeParse({ ...apbc, gamePitching }).success).toBe(false);
});

it.each([
  [2024, "europe", [
    ["2024-03-06", "international:team:eur", 0, "international:team:jpn", 5],
    ["2024-03-07", "international:team:jpn", 2, "international:team:eur", 0],
  ]],
  [2024, "czechia", [
    ["2024-11-09", "international:team:cze", 1, "international:team:jpn", 7],
    ["2024-11-10", "international:team:jpn", 9, "international:team:cze", 0],
  ]],
  [2025, "netherlands", [
    ["2025-03-05", "international:team:ned", 0, "international:team:jpn", 5],
    ["2025-03-06", "international:team:jpn", 9, "international:team:ned", 0],
  ]],
  [2025, "korea", [
    ["2025-11-15", "international:team:kor", 4, "international:team:jpn", 11],
    ["2025-11-16", "international:team:jpn", 7, "international:team:kor", 7],
  ]],
] as const)("keeps the %i %s exhibition results in their own competition and source revision", (year, opponent, expected) => {
  const id = `international:tournament:exhibition:${year}:${opponent}`;
  const edition = japanResultsByTournament.get(id)!;
  expect(edition.games.map(game => [game.localDate, game.awayTeamId, game.result?.awayRuns, game.homeTeamId, game.result?.homeRuns]))
    .toEqual(expected);
  for (const game of edition.games) {
    expect(game).toMatchObject({
      competition: "international", tournamentId: id, round: "exhibition", status: "final", timeZone: "Asia/Tokyo",
      scheduledAt: null, source: { sourceRevisionId: "1384703135" },
    });
  }
  expect(edition.sources[0]?.url).toBe("https://en.wikipedia.org/w/index.php?oldid=1384703135");
  if (opponent === "czechia") {
    expect(edition.editionRevision).toBe(3);
    expect(edition.coverage.gameHighlights.status).toBe("partial");
    expect(edition.gameHighlights.map(row => [row.gameId, row.winningPitcherId, row.homeRuns])).toEqual([
      [edition.games[0]!.id, "international:player:jawiki:3528446", [{ playerId: "international:player:jawiki:3858956", count: 1 }]],
      [edition.games[1]!.id, "international:player:jawiki:4236478", [{ playerId: "international:player:jawiki:4037204", count: 1 }]],
    ]);
    expect(edition.games.map(game => edition.participation.filter(p => p.kind === "appeared" && p.gameId === game.id).length)).toEqual([14, 17]);
    expect(new Set(edition.participation.map(p => p.playerId))).toEqual(new Set(edition.identities.map(p => p.playerId)));
    expect(edition.identities).toHaveLength(28);
    const selections = edition.participation.filter(p => p.kind === "selected");
    expect(selections).toHaveLength(28);
    expect(selections.filter(p => p.date === "2024-10-28")).toHaveLength(4);
    expect(new Set(edition.participation.filter(p => p.kind === "appeared").map(p => p.playerId)).size).toBe(24);
    for (const [canonicalId, games] of [
      ["92a02594-a4f7-498c-bb83-8a41855b4645", 2], ["4729b1b3-9896-485a-a41b-0b269ed5b0b6", 1],
    ] as const) {
      expect(japanPlayerTournamentRecords(canonicalId).find(row => row.tournamentId === id))
        .toMatchObject({ confirmedGames: games, selected: true, stats: [] });
    }
    expect(edition.participation.every(p => p.source.sourceRevisionId === "111780580")).toBe(true);
    expect(edition.coverage.appearances.status).toBe("partial");
  } else {
    expect(edition.participation).toHaveLength(0);
    expect(edition.coverage.appearances.status).toBe("uncollected");
  }
  expect(edition.playerStats).toHaveLength(0);
  expect(edition.coverage.results.status).toBe("partial");
  for (const field of ["schedule", "selections", "registrations", "playerStats"] as const) {
    expect(edition.coverage[field].status).toBe(field === "selections" && opponent === "czechia" ? "partial" : "uncollected");
  }
});

it.each([
  ["miyazaki", [
    ["2026-02-22", "international:club:npb:hawks", 3, teamId, 13],
    ["2026-02-23", teamId, 0, "international:club:npb:hawks", 4],
  ]],
  ["nagoya", [
    ["2026-02-27", "international:club:npb:dragons", 3, teamId, 5],
    ["2026-02-28", teamId, 7, "international:club:npb:dragons", 3],
  ]],
  ["wbc-osaka", [
    ["2026-03-02", teamId, 3, "international:club:npb:buffaloes", 4],
    ["2026-03-03", teamId, 5, "international:club:npb:tigers", 4],
  ]],
] as const)("admits only confirmed results for the 2026 %s exhibition", (venue, expected) => {
  const id = `international:tournament:exhibition:2026:${venue}`;
  const evidence = japanResultsByTournament.get(id)!;
  expect(evidence.games.map(game => [game.localDate, game.awayTeamId, game.result?.awayRuns, game.homeTeamId, game.result?.homeRuns]))
    .toEqual(expected);
  for (const game of evidence.games) {
    expect(game).toMatchObject({
      competition: "international", tournamentId: id, round: "exhibition", status: "final", timeZone: "Asia/Tokyo",
      scheduledAt: null, source: { sourceRevisionId: "111634786" },
    });
  }
  expect(evidence.sources[0]?.url).toBe("https://ja.wikipedia.org/w/index.php?oldid=111634786");
  expect(evidence.participation).toHaveLength(0);
  expect(evidence.playerStats).toHaveLength(0);
  expect(evidence.coverage.results).toMatchObject({ status: "partial", scope: { kind: "team", teamId } });
  for (const field of ["schedule", "selections", "registrations", "appearances", "playerStats"] as const) {
    expect(evidence.coverage[field].status).toBe("uncollected");
  }
  const wbc = japanResultsByTournament.get("international:tournament:wbc:2026")!;
  expect(wbc.games).toHaveLength(5);
  expect(wbc.games.every(game => !game.homeTeamId?.includes(":club:") && !game.awayTeamId?.includes(":club:"))).toBe(true);
});
