import { expect, it } from "vitest";
import { buildPlayerEventList } from "../src/application/npb-player-event-list";
import { draftEntries } from "../src/data/npb-verified-draft-entry";
import { kojimaRenewal, kojimaRenewalIdentity, kojimaRenewalSource } from "../src/data/npb-reviewed-contract-renewal";
import { reviewedFaAgreements } from "../src/data/npb-reviewed-fa-agreements";
import { homeMovementRecords } from "../src/presentation/npb-home-context";
import { eventFixture, eventPerson } from "./fixtures/npb-player-events";

it("matches the existing identity, retains the annual facts and dates each source independently", () => {
  expect(draftEntries.find(e => e.playerId === kojimaRenewal.playerId)).toMatchObject({
    npbId: kojimaRenewalIdentity.npbId, wikidataId: kojimaRenewalIdentity.wikidataId, teamId: "npb:team:lions",
  });
  const base = eventFixture();
  const list = buildPlayerEventList(base);
  expect(list.events.filter(e => !e.profileSource)).toEqual(base.events);
  expect(list.source).toEqual(base.source);
  expect(list.events.find(e => e.id === kojimaRenewal.id)).toMatchObject({ ...kojimaRenewal, profileSource: kojimaRenewalSource, fromTeamId: null, toTeamId: null });
  const observed = Date.parse(kojimaRenewalSource.observedAt);
  expect(homeMovementRecords(list, observed - 1, [])).toEqual([]);
  expect(homeMovementRecords(list, observed, []).map(({event}) => event.id)).toEqual([kojimaRenewal.id]);
});
it("avoids duplicates after an annual update and withholds a conflicting identity", () => {
  const base = eventFixture();
  const annual = { ...base, players: [...base.players, kojimaRenewalIdentity], events: [...base.events, { ...kojimaRenewal, sourceRevision: base.source.revision }] };
  expect(buildPlayerEventList(annual).events.filter(e => e.kind !== "fa_agreement")).toEqual([...annual.events].reverse());
  const conflict = { ...base, players: [{ ...eventPerson, wikidataId: kojimaRenewalIdentity.wikidataId }] };
  expect(buildPlayerEventList(conflict).events.filter(e => e.kind !== "fa_agreement")).toEqual(conflict.events);
});

it("retains prior records when appending separate club agreement evidence and avoids future duplicates", () => {
  const base = eventFixture();
  const [uebayashi] = reviewedFaAgreements;
  const declaration = { ...base.events[0]!, playerId: uebayashi!.identity.playerId, kind: "fa_declaration" as const };
  const list = buildPlayerEventList({ ...base, players: [...base.players, uebayashi!.identity], events: [declaration] });
  expect(list.events.filter(e => e.playerId === declaration.playerId).map(e => e.kind)).toEqual(["fa_agreement", "fa_declaration"]);
  expect(list.players.filter(p => p.playerId === declaration.playerId)).toHaveLength(1);
  expect(list.events.filter(e => e.kind === "fa_agreement").map(e => e.relatedTeamIds)).toEqual([
    ["npb:team:carp", "npb:team:hawks"], ["npb:team:eagles", "npb:team:carp"],
    ["npb:team:marines", "npb:team:tigers"], ["npb:team:carp", "npb:team:marines"],
    ["npb:team:buffaloes", "npb:team:tigers"], ["npb:team:dragons", "npb:team:tigers"],
    ["npb:team:baystars", "npb:team:buffaloes"], ["npb:team:buffaloes", "npb:team:baystars"],
  ]);
  const improved = { ...base, players: [...base.players, uebayashi!.identity], events: [...base.events, uebayashi!.event] };
  expect(buildPlayerEventList(improved).events.filter(e => e.playerId === uebayashi!.identity.playerId)).toEqual([uebayashi!.event]);
});

it("links each FA agreement to a distinct verified identity without changing roster or effective date", () => {
  const list = buildPlayerEventList(eventFixture());
  const agreements = list.events.filter(row => row.kind === "fa_agreement");
  expect(new Set(agreements.map(row => row.playerId)).size).toBe(8);
  expect(agreements.map(row => [list.players.find(p => p.playerId === row.playerId)?.name, row.recordedDate])).toEqual([
    ["森下暢仁", "2026-12-08"], ["太田光", "2026-12-03"], ["小島和哉", "2026-12-02"], ["坂倉将吾", "2026-11-30"],
    ["中川圭太", "2026-11-28"], ["上林誠知", "2026-11-24"], ["戸柱恭孝", "2026-11-23"], ["宗佑磨", "2026-11-21"],
  ]);
  for (const row of agreements) {
    expect(row).toMatchObject({ fromTeamId: null, toTeamId: null, effectiveDate: null });
    expect(row.profileSource?.url).toContain("oldid=" + row.sourceRevision);
    expect(row.profileSource?.officialUrl).toMatch(/^https:\/\//);
  }
});
