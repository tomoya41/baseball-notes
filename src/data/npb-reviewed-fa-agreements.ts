import { eventIdentitySchema, playerEventSchema } from "../domain/npb-player-events";

// Japanese Wikipedia contributors, CC BY-SA 4.0. Dates mark the clubs' announcements of agreement.
// The clubs' public notices precede the NPB filing dates. Neither date proves a current roster assignment.
const transferAnnouncements = [
  {
    name: "宗佑磨", playerId: "822e3e5d-b156-4208-925c-5f702da095c0", npbId: "11815130", wikidataId: "Q18818206",
    id: "npb:event:db2e82abf6b86ead6fb80ceb", recordedDate: "2026-11-21", clubs: ["npb:team:buffaloes", "npb:team:baystars"],
    page: 3105382, revision: 112194512, excerpt: "宗佑磨がFAでDeNAに移籍することが発表された。",
    statementSha256: "a56b2e7e8e5ddd498c795eab567a8e84d97018cfb9c006dc1268fc416ff0dda6",
    contentSha256: "bde80df4499e7571041f712aa96334330150fd7d37a031a54131bf8af8417202",
    officialLabel: "DeNAの契約合意発表", officialUrl: "https://sp.baystars.co.jp/news/2026/11/1121_02.php",
  },
  {
    name: "戸柱恭孝", playerId: "563a1c57-aed4-4c50-b14c-f9e9f9747858", npbId: "41245132", wikidataId: "Q22119662",
    id: "npb:event:641675d3b12ca45f1c236bdd", recordedDate: "2026-11-23", clubs: ["npb:team:baystars", "npb:team:buffaloes"],
    page: 3323973, revision: 112191594, excerpt: "FAとなった戸柱恭孝がオリックスと契約した。",
    statementSha256: "0f9a91586ec86fb259a9f21d6caef6da2b08763cd4bf897ce39608f7223fbbef",
    contentSha256: "ef70c8008850be1be4951b587806e22292d43a5dcc6031284225cb02126dd591",
    officialLabel: "オリックスの獲得発表", officialUrl: "https://www.buffaloes.co.jp/news/detail/20260a112305.html",
  },
  {
    name: "坂倉将吾", playerId: "bbc05bca-2b40-457a-9c8b-96194fe896d0", npbId: "11915134", wikidataId: "Q29526420",
    id: "npb:event:b37e4e8d3aec3e521b7e8491", recordedDate: "2026-11-30", clubs: ["npb:team:carp", "npb:team:marines"],
    page: 3586306, revision: 112170974, excerpt: "ロッテが坂倉将吾の入団を発表した。",
    statementSha256: "f82b55ce7a9eb04f05a97f71b50a56065d6e796b9466ede67b33874edfddcacb",
    contentSha256: "301aaeaada6005ba4ec1b14ba14bf9c081a8cff5d772869a50c35f74e085b716",
    officialLabel: "ロッテの入団発表", officialUrl: "https://www.marines.co.jp/news/detail/20261130-03.html",
  },
  {
    name: "小島和哉", playerId: "2ff53a45-253a-4a70-bab5-daef2f8042ef", npbId: "11515138", wikidataId: "Q62601485",
    id: "npb:event:4cf7035cf8ce59c439a6dad6", recordedDate: "2026-12-02", clubs: ["npb:team:marines", "npb:team:tigers"],
    page: 3914451, revision: 112116066, excerpt: "小島和哉がFAで阪神に移籍することが発表された。",
    statementSha256: "81ffdaca3f92aa72dcff268aff12bd5ad18c4d55495f393661976801410cea52",
    contentSha256: "f75cc4db63e9793de3cd6bf9d84c53fee5b5fbb135a24439f9ae8d1cf4096166",
    officialLabel: "阪神の契約合意発表", officialUrl: "https://hanshintigers.jp/news/topics/info_11476.html",
  },
  {
    name: "森下暢仁", playerId: "d46ad900-3923-446e-934a-73256945d02c", npbId: "53155151", wikidataId: "Q76970257",
    id: "npb:event:49b68b293a2e682594011ffd", recordedDate: "2026-12-08", clubs: ["npb:team:carp", "npb:team:hawks"],
    page: 4031084, revision: 112191980, excerpt: "森下暢仁がFAでソフトバンクに移籍することが発表された。",
    statementSha256: "ae6ad7cab6e42c1583d9667bc7c3bbf1f03649557d7f4f5de9414d4715dc4131",
    contentSha256: "1af2e896bd07255f29b36d2005bb9b716d63436e33600685b0b0ca8fdfee7e92",
    officialLabel: "ソフトバンクの入団発表", officialUrl: "https://www.softbankhawks.co.jp/news/detail/20261208_001.html",
  },
].map(({ name, playerId, npbId, wikidataId, id, recordedDate, clubs, page, revision, excerpt, statementSha256,
  contentSha256, officialLabel, officialUrl }) => ({
  identity: eventIdentitySchema.parse({ playerId, npbId, wikidataId, name, article: name, identityRevision: revision }),
  event: playerEventSchema.parse({
    id, playerId, kind: "fa_agreement", recordedDate, announcementDate: null, effectiveDate: null,
    status: "encyclopedia_record", relatedTeamIds: clubs, fromTeamId: null, toTeamId: null,
    sourceRevision: revision, statementSha256, excerpt,
  }),
  source: {
    url: `https://ja.wikipedia.org/w/index.php?curid=${page}&oldid=${revision}`,
    contentSha256, observedAt: "2026-12-21T14:23:49.787Z",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/", officialLabel, officialUrl,
  },
}));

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
  ...transferAnnouncements,
];
