import { readNpbPlayerEvents } from "./npb-player-events-reader";
import { kojimaRenewal, kojimaRenewalIdentity, kojimaRenewalSource } from "../data/npb-reviewed-contract-renewal";
import type { NpbPlayerEvents, PlayerEvent } from "../domain/npb-player-events";

export type EventListRecord = PlayerEvent & { profileSource?: typeof kojimaRenewalSource };
export type PlayerEventList = Pick<NpbPlayerEvents, "source" | "observedAt" | "players"> & { events: EventListRecord[] };

// The immutable annual timeline is verified by its own reader. Its dates and hash cover only that timeline.
export function buildPlayerEventList({ source, observedAt, players, events }: NpbPlayerEvents): PlayerEventList {
  const base = { source, observedAt, players, events };
  const identity = kojimaRenewalIdentity;
  const existing = players.find(p => p.playerId === identity.playerId);
  if (players.some(p => (p.npbId === identity.npbId || p.wikidataId === identity.wikidataId || p.article === identity.article)
      && p.playerId !== identity.playerId) || (existing && (existing.npbId !== identity.npbId || existing.wikidataId !== identity.wikidataId || existing.article !== identity.article))) return base;
  if (events.some(e => e.id === kojimaRenewal.id ||
      (e.playerId === identity.playerId && e.kind === "contract_renewal" && e.recordedDate === kojimaRenewal.recordedDate))) return base;
  return { source, observedAt, players: existing ? players : [...players, identity],
    events: [...events, { ...kojimaRenewal, profileSource: kojimaRenewalSource }]
      .sort((a, b) => b.recordedDate.localeCompare(a.recordedDate) || a.id.localeCompare(b.id)) };
}

export async function readNpbPlayerEventList() {
  return buildPlayerEventList(await readNpbPlayerEvents());
}
