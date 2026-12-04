import { readNpbPlayerEvents } from "./npb-player-events-reader";
import { kojimaRenewal, kojimaRenewalIdentity, kojimaRenewalSource } from "../data/npb-reviewed-contract-renewal";
import { reviewedFaAgreements } from "../data/npb-reviewed-fa-agreements";
import type { NpbPlayerEvents, PlayerEvent } from "../domain/npb-player-events";

export type EventListRecord = PlayerEvent & { profileSource?: typeof kojimaRenewalSource };
export type PlayerEventList = Pick<NpbPlayerEvents, "source" | "observedAt" | "players"> & { events: EventListRecord[] };

const reviewedEvents = [
  { identity: kojimaRenewalIdentity, event: kojimaRenewal, source: kojimaRenewalSource },
  ...reviewedFaAgreements,
];

// The immutable annual timeline is verified by its own reader. Its dates and hash cover only that timeline.
export function buildPlayerEventList({ source, observedAt, players, events }: NpbPlayerEvents): PlayerEventList {
  const resultPlayers = [...players];
  const resultEvents: EventListRecord[] = [...events];
  for (const { identity, event, source: profileSource } of reviewedEvents) {
    const existing = resultPlayers.find(p => p.playerId === identity.playerId);
    if (existing && (existing.npbId !== identity.npbId || existing.wikidataId !== identity.wikidataId || existing.article !== identity.article)) continue;
    if (resultPlayers.some(p => p.playerId !== identity.playerId &&
      (p.npbId === identity.npbId || p.wikidataId === identity.wikidataId || p.article === identity.article))) continue;
    if (resultEvents.some(e => e.id === event.id ||
      (e.playerId === event.playerId && e.kind === event.kind && e.recordedDate === event.recordedDate))) continue;
    if (!existing) resultPlayers.push(identity);
    resultEvents.push({ ...event, profileSource });
  }
  resultEvents.sort((a, b) => b.recordedDate.localeCompare(a.recordedDate) || a.id.localeCompare(b.id));
  return { source, observedAt, players: resultPlayers, events: resultEvents };
}

export async function readNpbPlayerEventList() {
  return buildPlayerEventList(await readNpbPlayerEvents());
}
