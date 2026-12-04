import { expect, it } from "vitest";
import { buildPlayerEventList } from "../src/application/npb-player-event-list";
import { draftEntries } from "../src/data/npb-verified-draft-entry";
import { kojimaRenewal, kojimaRenewalIdentity, kojimaRenewalSource } from "../src/data/npb-reviewed-contract-renewal";
import { homeMovementRecords } from "../src/presentation/npb-home-context";
import { eventFixture, eventPerson } from "./fixtures/npb-player-events";

it("matches the existing identity, retains the annual facts and dates each source independently", () => {
  expect(draftEntries.find(e => e.playerId === kojimaRenewal.playerId)).toMatchObject({
    npbId: kojimaRenewalIdentity.npbId, wikidataId: kojimaRenewalIdentity.wikidataId, teamId: "npb:team:lions",
  });
  const base = eventFixture();
  const list = buildPlayerEventList(base);
  expect(list.events.slice(1)).toEqual(base.events);
  expect(list.source).toEqual(base.source);
  expect(list.events[0]).toMatchObject({ ...kojimaRenewal, profileSource: kojimaRenewalSource, fromTeamId: null, toTeamId: null });
  const observed = Date.parse(kojimaRenewalSource.observedAt);
  expect(homeMovementRecords(list, observed - 1, [])).toEqual([]);
  expect(homeMovementRecords(list, observed, []).map(({event}) => event.id)).toEqual([kojimaRenewal.id]);
});
it("avoids duplicates after an annual update and withholds a conflicting identity", () => {
  const base = eventFixture();
  const annual = { ...base, players: [...base.players, kojimaRenewalIdentity], events: [...base.events, { ...kojimaRenewal, sourceRevision: base.source.revision }] };
  expect(buildPlayerEventList(annual).events).toEqual(annual.events);
  const conflict = { ...base, players: [{ ...eventPerson, wikidataId: kojimaRenewalIdentity.wikidataId }] };
  expect(buildPlayerEventList(conflict).events).toEqual(conflict.events);
});
