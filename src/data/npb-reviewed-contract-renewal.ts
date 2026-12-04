import { eventIdentitySchema, playerEventSchema } from "../domain/npb-player-events";

// Japanese Wikipedia contributors, 小島大河, CC BY-SA 4.0. The summary omits estimated salary.
export const kojimaRenewalIdentity = eventIdentitySchema.parse({
  playerId: "ae44f92d-c4be-4d52-a5ab-aa44f323b67b", npbId: "41745152", wikidataId: "Q136653733",
  name: "小島大河", article: "小島大河", identityRevision: 111782486,
});
export const kojimaRenewal = playerEventSchema.parse({
  id: "npb:event:12c83610b7502f1eae25b27b", kind: "contract_renewal", playerId: kojimaRenewalIdentity.playerId,
  recordedDate: "2026-12-03", announcementDate: null, effectiveDate: null, status: "encyclopedia_record",
  relatedTeamIds: ["npb:team:lions"], fromTeamId: null, toTeamId: null, sourceRevision: 112013338,
  statementSha256: "03fa11459983e1a8bc36f41a859436ff80de088097428f10387749cc2b69efda",
  excerpt: "小島大河が西武と契約を更改した。",
});
export const kojimaRenewalSource = {
  url: "https://ja.wikipedia.org/w/index.php?curid=5156099&oldid=112013338",
  contentSha256: "5556701b97c539aa72e1ab62990eb5b261867443b7979151d3f68279a6be13e9",
  observedAt: "2026-12-04T06:20:24Z",
  licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
  officialLabel: "西武の契約更改発表",
  officialUrl: "https://www.seibulions.jp/news/detail/202601111198.html",
};
