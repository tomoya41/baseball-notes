import type { NpbHistoricalRow } from "../domain/npb-historical";

// Only the reviewed derived cells may be recalculated. Each digest includes the
// original expanded row, revision, role, year, club and all three identity keys.
// Counting discrepancies remain quarantined. See npb-data-resolution-2026-10-27.md.
const reviewedRates = [
  // 角中勝也 · 111036186
  { playerId: "b269eafc-223f-4c91-97d0-3f6fe1855011", season: 2025, role: "batting", teamId: "npb:team:marines",
    digest: "9883e16888236ec474c2481be17b0eb842c94b5a66e78544bd61f7fb75b40546", fields: ["OBP", "SLG"] },
  // 関根大気 · 110629182
  { playerId: "07ac28ca-b726-4fb0-aeb1-ebf5cc131cdc", season: 2025, role: "batting", teamId: "npb:team:baystars",
    digest: "f5c122500368caefdc13aedd6fd8f3abda4f8fe58d7fbafded246b759a8c9432", fields: ["OBP", "SLG"] },
  // 山本泰寛 · 111176376
  { playerId: "6be94884-80ed-4ee4-bce6-4d56ac08675a", season: 2025, role: "batting", teamId: "npb:team:dragons",
    digest: "633d009f697525dcd06498d9966a772e9f23b67d1ed12595dda6e93ae6d5fc6a", fields: ["OPS"] },
  // 伏見寅威 · 111124246
  { playerId: "02893740-7fd5-43dc-9ff4-bb014e13a691", season: 2025, role: "batting", teamId: "npb:team:fighters",
    digest: "eeb9108654be10f64dfc2a773af453874bdb510df8eed546fe4637bdc43d7276", fields: ["OBP", "SLG"] },
  // 堀岡隼人 · 111205866
  { playerId: "ce638dac-7a1b-40c2-b99f-71a63b9fb9f3", season: 2025, role: "pitching", teamId: "npb:team:baystars",
    digest: "475575c06441a0c5b112ba0827fdd1113dd6daeec5377fe7ec1035f7580868d7", fields: ["WHIP"] },
  // 池田陵真 · 111120891
  { playerId: "b222fd66-da38-4cd0-8ed6-9671a7f93d09", season: 2023, role: "batting", teamId: "npb:team:buffaloes",
    digest: "853ca1a220f57d4f7f09f201d85960211a63151b51ba60c09e625d72afd75a5e", fields: ["OBP"] },
] as const;

export function reviewedRegularRates(row: Pick<NpbHistoricalRow, "playerId" | "teamId" | "season" | "role">) {
  return reviewedRates.find(item => item.playerId === row.playerId && item.teamId === row.teamId &&
    item.season === row.season && item.role === row.role);
}
