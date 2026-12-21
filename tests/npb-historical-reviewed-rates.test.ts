import { expect, it } from "vitest";
import { parseWikipediaHistorical } from "../src/infrastructure/providers/wikipedia-npb-historical";

// Expanded cells adapted from the Japanese Wikipedia contributors, CC BY-SA 4.0.
// Each oldid below is a source revision. Full links and verification in docs/npb-data-resolution-2026-10-27.md.
const reviewed = [
  { name: "角中勝也", revision: 111036186, season: 2025, team: "marines", role: "batting",
    playerId: "b269eafc-223f-4c91-97d0-3f6fe1855011", npbId: "41545114", wikidataId: "Q2263002",
    cells: "{{By2|2025}}||[[千葉ロッテマリーンズ|ロッテ]]||27||53||42||3||7||0||0||1||10||5||1||0||2||1||8||0||0||9||0||.167||.238||.294||.532", expected: {"OBP":0.294,"SLG":0.238,"OPS":0.532} },
  { name: "関根大気", revision: 110629182, season: 2025, team: "baystars", role: "batting",
    playerId: "07ac28ca-b726-4fb0-aeb1-ebf5cc131cdc", npbId: "31935139", wikidataId: "Q17160278",
    cells: "{{By2|2025}}||[[横浜DeNAベイスターズ|DeNA]]||9||23||23||2||4||3||0||0||7||1||0||0||0||0||0||0||0||2||1||.174||.304||.174||.478", expected: {"OBP":0.174,"SLG":0.304,"OPS":0.478} },
  { name: "山本泰寛", revision: 111176376, season: 2025, team: "dragons", role: "batting",
    playerId: "6be94884-80ed-4ee4-bce6-4d56ac08675a", npbId: "93195132", wikidataId: "Q22117372",
    cells: "{{by2|2025}}||[[中日ドラゴンズ|中日]]||112||372||347||23||84||12||2||4||112||23||3||2||14||0||10||0||1||62||5||.242||.265||.323||.568", expected: {"OPS":0.588} },
  { name: "伏見寅威", revision: 111124246, season: 2025, team: "fighters", role: "batting",
    playerId: "02893740-7fd5-43dc-9ff4-bb014e13a691", npbId: "61065137", wikidataId: "Q11381100",
    cells: "{{by2|2025}}||[[北海道日本ハムファイターズ|日本ハム]]||64||175||158||7||38||5||0||2||49||11||0||0||5||0||10||0||2||34||5||.241||.310||.294||.604", expected: {"OBP":0.294,"SLG":0.31,"OPS":0.604} },
  { name: "堀岡隼人", revision: 111205866, season: 2025, team: "baystars", role: "pitching",
    playerId: "ce638dac-7a1b-40c2-b99f-71a63b9fb9f3", npbId: "71875134", wikidataId: "Q30927731",
    cells: "{{By2|2025}}||[[横浜DeNAベイスターズ|DeNA]]||13||0||0||0||0||0||0||0||0||----||62||13.0||17||1||8||1||0||19||0||0||6||5||3.46||2.08", expected: {"WHIP":1.92,"outsRecorded":39} },
  { name: "池田陵真", revision: 111120891, season: 2023, team: "buffaloes", role: "batting",
    playerId: "b222fd66-da38-4cd0-8ed6-9671a7f93d09", npbId: "41145155", wikidataId: "Q111113327",
    cells: "{{By2|2023}}||[[オリックス・バファローズ|オリックス]]||12||39||34||4||7||1||0||0||8||0||1||0||0||0||4||0||1||9||1||.206||.305||.235||.543", expected: {"OBP":0.308} },
];

it.each(reviewed)("recalculates only the pinned derived cells for $name", row => {
  const heading = row.role === "batting" ? "年度別打撃成績" : "年度別投手成績";
  const template = row.role === "batting" ? heading : "投手成績";
  const parse = (cells: string, revid = row.revision, playerId = row.playerId) => {
    const content = ["=== " + heading + " ===", "{| {{" + template + "}}", "|-", "|" + cells, "|}"].join("\n");
    return parseWikipediaHistorical({
      title: row.name, pageprops: { wikibase_item: row.wikidataId },
      revisions: [{ revid, timestamp: "2026-01-01T00:00:00Z", slots: { main: { content } } }],
    }, { playerId, npbId: row.npbId, wikidataId: row.wikidataId }, [row.season]);
  };
  const result = parse(row.cells);
  expect(result.issues).toEqual([]);
  expect(result.rows).toMatchObject([{ season: row.season, role: row.role, teamId: "npb:team:" + row.team, metrics: row.expected }]);
  for (const stale of [
    parse(row.cells, row.revision + 1),
    parse(row.cells, row.revision, "00000000-0000-4000-8000-000000000001"),
    parse(row.cells.replace(/\|\|\d+\|\|/, "||999||")),
  ]) {
    expect(stale.rows).toEqual([]);
    expect(stale.issues[0]?.reason).toContain("Rate discrepancy");
  }
});
