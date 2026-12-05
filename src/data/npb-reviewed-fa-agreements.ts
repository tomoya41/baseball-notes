import { eventIdentitySchema, playerEventSchema } from "../domain/npb-player-events";

// Japanese Wikipedia contributors, CC BY-SA 4.0. Dates mark the clubs' announcements of agreement.
export const reviewedFaAgreements = [
  {
    identity: eventIdentitySchema.parse({
      playerId: "7344da93-565d-4841-8f8f-d1a61ff4e0c4", npbId: "91395139", wikidataId: "Q16264443",
      name: "上林誠知", article: "上林誠知", identityRevision: 112005707,
    }),
    event: playerEventSchema.parse({
      id: "npb:event:6ed21261e2a9942ac03c2efc", playerId: "7344da93-565d-4841-8f8f-d1a61ff4e0c4", kind: "fa_agreement", recordedDate: "2026-11-24",
      announcementDate: null, effectiveDate: null, status: "encyclopedia_record",
      relatedTeamIds: ["npb:team:dragons", "npb:team:tigers"], fromTeamId: null, toTeamId: null,
      sourceRevision: 112005707, statementSha256: "feb592d67614b0837847188851626ed4df08951ccaf7ac66c77922490143e44e",
      excerpt: "上林誠知が国内FA権を行使し、阪神と選手契約を結ぶことで合意した。",
    }),
    source: {
      url: "https://ja.wikipedia.org/w/index.php?curid=2949872&oldid=112005707",
      contentSha256: "061857457b19f4aa00e1ff2eba8c3bea7efd17a0188aca2704f80baaef4c1d56", observedAt: "2026-12-04T13:13:23Z",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
      officialLabel: "阪神の契約合意発表", officialUrl: "https://score.hanshintigers.jp/news/topics/info_11441.html",
    },
  },
  {
    identity: eventIdentitySchema.parse({
      playerId: "ab0ec4db-37b0-4fd7-9446-6220bdf78239", npbId: "71375138", wikidataId: "Q64782554",
      name: "太田光", article: "太田光 (野球)", identityRevision: 112017483,
    }),
    event: playerEventSchema.parse({
      id: "npb:event:8887b450ca9bae4c9619ffae", playerId: "ab0ec4db-37b0-4fd7-9446-6220bdf78239", kind: "fa_agreement", recordedDate: "2026-12-03",
      announcementDate: null, effectiveDate: null, status: "encyclopedia_record",
      relatedTeamIds: ["npb:team:eagles", "npb:team:carp"], fromTeamId: null, toTeamId: null,
      sourceRevision: 112017483, statementSha256: "7054253a44ff43b837eba2b63ab5233ef3b3bb7e40c6e297628d0e080a8d4d28",
      excerpt: "太田光が国内FA権を行使し、広島と選手契約を結ぶことで合意した。",
    }),
    source: {
      url: "https://ja.wikipedia.org/w/index.php?curid=3904733&oldid=112017483",
      contentSha256: "b85918ba559d00abe2498d8ccd207f0111710a16735e7f32df8622379300734f", observedAt: "2026-12-04T13:13:23Z",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
      officialLabel: "広島の契約合意発表", officialUrl: "https://www.carp.co.jp/news/20261203_01",
    },
  },
  {
    identity: eventIdentitySchema.parse({
      playerId: "a4d91a39-9764-409c-978a-d73d4af0deec", npbId: "51255138", wikidataId: "Q60685509",
      name: "中川圭太", article: "中川圭太", identityRevision: 111937927,
    }),
    event: playerEventSchema.parse({
      id: "npb:event:2ee0fb7657e054fc7a3e3a6f", playerId: "a4d91a39-9764-409c-978a-d73d4af0deec", kind: "fa_agreement", recordedDate: "2026-11-28",
      announcementDate: null, effectiveDate: null, status: "encyclopedia_record",
      relatedTeamIds: ["npb:team:buffaloes", "npb:team:tigers"], fromTeamId: null, toTeamId: null,
      sourceRevision: 111937927, statementSha256: "f8770943f228294aa1f1aae344a7dcc9c81f29b79c3cc68c30160a3e9fb812cd",
      excerpt: "中川圭太が阪神と選手契約を結ぶことで合意した。",
    }),
    source: {
      url: "https://ja.wikipedia.org/w/index.php?curid=3885904&oldid=111937927",
      contentSha256: "30996829d55e1d1356c3b8d649d34387d391e5b0b57879ffadeea83e4b3d4be2", observedAt: "2026-12-04T23:51:51Z",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
      officialLabel: "阪神の契約合意発表", officialUrl: "https://score.hanshintigers.jp/news/topics/info_11457.html",
    },
  },
];
