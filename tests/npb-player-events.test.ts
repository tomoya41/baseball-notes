import { describe, expect, it } from "vitest";
import { parseWikipediaPlayerEvents } from "../src/infrastructure/providers/wikipedia-npb-player-events";
import { npbPlayerEventsSchema, compareEventSnapshots, citedClauseEventTransformation, citedOffseasonEventTransformation, legacyEventTransformation } from "../src/domain/npb-player-events";
import { appendReviewedNpbEvents } from "../src/infrastructure/providers/npb-event-append";
import { npbEventQuery } from "../src/domain/npb-event-query";
import { portableRoute } from "../src/domain/product-sharing";
import { canonicalDeepLink, parentNativeRoute } from "../src/domain/native-navigation";
import { citation, eventFixture, eventPage, eventPerson, otherEventPerson, retirement } from "./fixtures/npb-player-events";
const parse = (body: string) => parseWikipediaPlayerEvents(eventPage(body), "2026-10-19T00:00:00Z", [eventPerson, otherEventPerson], "a".repeat(64));
describe("explicit sourced movement observations", () => {
  it("retains reported date/provenance, never certifies a roster, retirement effective date or official announcement", () => {
    const d = eventFixture(), e = d.events[0]!;
    expect(e).toMatchObject({ kind: "retirement_announcement", recordedDate: "2026-09-28", status: "encyclopedia_record", fromTeamId: null, toTeamId: null, announcementDate: null, effectiveDate: null });
    expect(d.coverage).toBe("partial"); expect(d.source.url).toContain("oldid=200"); expect(e.excerpt).toContain("今季限り"); expect(e.excerpt).not.toContain("<ref>");
  });
  it.each([
    [`** 北海道日本ハムファイターズの[[架空太郎]]が金銭トレードで中日ドラゴンズに移籍することを両球団が発表${citation}。`, "trade"],
    [`** 阪神タイガースは、育成選手の[[架空太郎]]と支配下選手契約を結んだことを発表。背番号は128→'''85'''${citation}。`, "registration_change"],
    [`** 阪神タイガースは、[[架空太郎]]と育成選手契約を締結したことを発表${citation}。`, "signing"],
    [`** 阪神タイガースは、[[架空太郎]]に自由契約を通達したと発表${citation}。`, "release"],
    [`** 阪神タイガースは、[[架空太郎]]に来季の契約を結ばない旨を通知したことを発表${citation}。`, "nonrenewal_notice"],
  ])("interprets only the explicit event grammar: %s", (body, kind) => {
    const e = parse(body).dataset.events[0]!; expect(e.kind).toBe(kind);
    if (kind === "trade") expect([e.fromTeamId, e.toTeamId]).toEqual(["npb:team:fighters", "npb:team:dragons"]);
    else expect([e.fromTeamId, e.toTeamId]).toEqual([null, null]);
  });
  it("splits an unambiguous shared nonrenewal notice by independently matched IDs, preserving the single shared evidence", () => {
    const body = `** 阪神タイガースは、[[架空太郎]]、育成の[[架空次郎]]の2選手に、来季の契約を結ばない旨を通知したことを発表${citation}。架空次郎は現役引退を表明${citation}。`;
    const d = parse(body).dataset;
    expect(d.events).toHaveLength(2); expect(new Set(d.events.map(e => e.playerId)).size).toBe(2);
    expect(d.events.every(e => e.kind === "nonrenewal_notice" && e.effectiveDate === null && e.fromTeamId === null && e.toTeamId === null)).toBe(true);
    expect(new Set(d.events.map(e => e.statementSha256)).size).toBe(1);
    expect(d.events[0]!.excerpt).not.toContain("引退");
    const partial = parse(body.replace("[[架空次郎]]", "[[未照合次郎]]"));
    expect(partial.dataset.events).toHaveLength(1); expect(partial.dataset.events[0]!.playerId).toBe(eventPerson.playerId);
    expect(partial.issues.map(i => i.reason)).toContain("unresolved_notice_participants");
  });
  it.each([
    `** 阪神タイガースは、[[架空太郎]]、[[架空次郎]]の3選手に、来季の契約を結ばない旨を通知したことを発表${citation}。`,
    `** 阪神タイガースは、[[架空太郎]]、架空次郎の2選手に、来季の契約を結ばない旨を通知したことを発表${citation}。`,
    `** 阪神タイガースは、[[架空太郎]]、[[架空太郎]]の2選手に、来季の契約を結ばない旨を通知したことを発表${citation}。`,
    `** 阪神タイガースは、[[架空太郎]]と[[架空次郎]]に自由契約を通達したと発表${citation}。`,
    `** 阪神タイガースは、[[架空太郎]]に来季の支配下契約を結ばない旨を通知し、育成選手契約を打診したことを発表${citation}。`,
    `** 阪神タイガースは、[[架空太郎]]に来季の契約を結ばない可能性を発表${citation}。`,
  ])("holds ambiguous/count-mismatched/differently scoped notices: %s", body => { expect(parse(body).dataset.events).toHaveLength(0); });
  it("never converts past nonrenewal or a waiver request into free agency or another new notice", () => {
    for (const body of [
      `** 阪神タイガースは、前年に戦力外となっていた[[架空太郎]]の現役引退を発表${citation}。`,
      `** 阪神タイガースは、[[架空太郎]]のウェーバー公示申請を発表${citation}。後に自由契約となった${citation}。`,
    ]) expect(parse(body).dataset.events).toHaveLength(0);
  });
  const compoundNotice = `** 阪神タイガースは、[[架空太郎]]、[[未照合三郎]]、架空次郎、[[架空次郎]]の4選手に対し、来季の契約を行わない旨を通知したこと${citation}、育成総合コーチの架空指導者が今季限りで退任すること${citation}、新任コーチ、及び来季のコーチングスタッフについて発表。`;
  it("keeps the notice when a development offer is added in parentheses", () => {
    const note = "(架空、金子には育成契約を打診)";
    const updated = compoundNotice.replace("通知したこと", "通知したこと" + note);
    expect(parse(updated).dataset.events).toEqual(parse(compoundNotice).dataset.events);
    for (const ambiguous of [updated.replace(note + citation, note), updated.replace("打診", "を締結")])
      expect(parse(ambiguous).dataset.events).toHaveLength(0);
  });
  it("uses only the cited notice after a distinct player becomes a scout", () => {
    const notice = `** 阪神タイガースは、[[架空次郎]]の今季限りでの現役引退と駐米スカウト就任${citation}、並びに[[未照合三郎]]、[[架空太郎]]の2選手に来季の契約を結ばない旨を通告したと発表${citation}。`;
    const { dataset, issues } = parse(notice);
    expect(dataset.events.map(e => [e.kind, e.playerId])).toEqual([["nonrenewal_notice", eventPerson.playerId]]);
    expect(dataset.events[0]?.excerpt).not.toMatch(/スカウト|架空次郎/);
    expect(issues.map(issue => issue.reason)).toEqual(["unresolved_notice_participants"]);
    for (const ambiguous of [notice.replace("2選手", "3選手"), notice.replace(`発表${citation}`, "発表"),
      notice.replace("並びに", "との報道を受け、別の球団が")])
      expect(parse(ambiguous).dataset.events).toHaveLength(0);
  });
  it("extracts only the separately cited player-notice clause of a reviewed compound announcement", () => {
    const result = parse(compoundNotice);
    expect(result.dataset.events).toHaveLength(2);
    expect(result.dataset.events.map(e => e.playerId).sort()).toEqual([eventPerson.playerId, otherEventPerson.playerId].sort());
    expect(result.dataset.events.every(e => e.kind === "nonrenewal_notice" && e.status === "encyclopedia_record" && e.effectiveDate === null && e.announcementDate === null && e.fromTeamId === null && e.toTeamId === null)).toBe(true);
    expect(result.dataset.events.every(e => !e.excerpt.includes("コーチ") && !e.excerpt.includes("退任"))).toBe(true);
    expect(result.issues.map(i => i.reason)).toEqual(["unresolved_notice_participants"]);
    expect(result.dataset.transformation).toBe(citedClauseEventTransformation);
    expect(eventFixture().transformation).toBe(legacyEventTransformation);
    expect(npbPlayerEventsSchema.safeParse(eventFixture()).success).toBe(true);
    // A bare name identical to an admitted display name never acquires its ID.
    expect(parse(compoundNotice.replace("[[架空次郎]]", "別の未照合名")).dataset.events.map(e => e.playerId)).toEqual([eventPerson.playerId]);
    const unrelated = parse(compoundNotice.replace("架空指導者", "別の指導者"));
    expect(unrelated.dataset.events).toEqual(result.dataset.events);
    expect(unrelated.dataset.source.contentSha256).not.toBe(result.dataset.source.contentSha256);
  });
  it.each([
    compoundNotice.replace("の4選手", "の3選手"),
    compoundNotice.replace("[[架空次郎]]", "[[架空太郎]]"),
    compoundNotice.replace("架空次郎、", "未照合三郎、未照合三郎、").replace("の4選手", "の5選手"),
    compoundNotice.replace("架空次郎、", "[[未照合三郎]]、"),
    compoundNotice.replace("架空次郎、", "架空次郎ほか2名、"),
    compoundNotice.replace("架空次郎、", "[[別球団]]の選手、"),
    compoundNotice.replace("架空次郎、", "@PLAYER@、"),
    compoundNotice.replace("通知したこと", "打診したこと"),
    compoundNotice.replace("通知したこと", "通知した可能性"),
    compoundNotice.replace(`通知したこと${citation}`, "通知したこと"),
    compoundNotice.replace(`退任すること${citation}`, "退任すること"),
    compoundNotice.replace("スタッフについて発表", "スタッフについて報道"),
    compoundNotice.replace("育成総合コーチの架空指導者", "[[架空太郎]]"),
    compoundNotice.replaceAll(citation, ""),
  ])("holds unsupported, mismatched or ambiguously cited compound notices: %s", body => {
    expect(parse(body).dataset.events).toHaveLength(0);
  });
  const mixedNotice = `** 阪神タイガースは、[[架空太郎]]、[[未照合次郎]]、[[未照合三郎]]の3選手に来季の契約を結ばないことを通知したこと、[[架空次郎]]を自由契約とすることを発表${citation}。`;
  it("assigns each explicit action only to the article-linked participants in its own clause", () => {
    const result = parse(mixedNotice), events = result.dataset.events;
    expect(events).toHaveLength(2);
    expect(events.find(e => e.playerId === eventPerson.playerId)?.kind).toBe("nonrenewal_notice");
    expect(events.find(e => e.playerId === otherEventPerson.playerId)).toMatchObject({ kind: "release", effectiveDate: null, announcementDate: null, fromTeamId: null, toTeamId: null, status: "encyclopedia_record" });
    expect(new Set(events.map(e => e.statementSha256)).size).toBe(1);
    expect(result.issues.map(i => i.reason)).toEqual(["unresolved_clause_participants"]);
    const resolved = parse(mixedNotice.replace("、[[未照合次郎]]、[[未照合三郎]]の3選手", "の1選手"));
    expect(resolved.dataset.events.map(e => [e.playerId, e.kind]).sort()).toEqual(events.map(e => [e.playerId, e.kind]).sort());
    expect(resolved.issues).toEqual([]);
    // Missing IDs must retain their positions rather than shift the final action.
    const onlyRelease = parse(mixedNotice.replace("[[架空太郎]]", "[[未照合太郎]]"));
    expect(onlyRelease.dataset.events.map(e => [e.playerId, e.kind])).toEqual([[otherEventPerson.playerId, "release"]]);
    const onlyNotice = parse(mixedNotice.replace("[[架空次郎]]", "[[未照合四郎]]"));
    expect(onlyNotice.dataset.events.map(e => [e.playerId, e.kind])).toEqual([[eventPerson.playerId, "nonrenewal_notice"]]);
  });
  it.each([
    mixedNotice.replace("の3選手", "の2選手"),
    mixedNotice.replace("[[未照合次郎]]", "未照合次郎"),
    mixedNotice.replace("[[架空次郎]]", "[[架空太郎]]"),
    mixedNotice.replace("[[未照合三郎]]", "[[未照合次郎]]"),
    mixedNotice.replace("自由契約とすることを発表", "育成契約を打診することを発表"),
    mixedNotice.replace("自由契約とすることを発表", "自由契約とする可能性を発表"),
    mixedNotice.replace("通知したこと、", "通知したこと、来季は"),
    mixedNotice.replace(citation, ""),
  ])("holds ambiguous, mismatched or unsupported compound statements: %s", body => {
    expect(parse(body).dataset.events).toHaveLength(0);
  });
  it("rejects source text that impersonates parser-owned identity, team or citation markers", () => {
    expect(() => parse(retirement.replace(citation, "§REF§"))).toThrow("Reserved reference marker");
    for (const body of [
      `** @tigers@は、[[架空太郎]]に来季の契約を結ばない旨を通知したことを発表${citation}。`,
      `** 阪神タイガースは、[[架空太郎]]、@PLAYER@の1選手に、来季の契約を結ばない旨を通知したことを発表${citation}。`,
    ]) expect(parse(body).dataset.events).toHaveLength(0);
  });
  it.each([
    retirement.replace("[[架空太郎]]", "架空太郎"), retirement.replace("[[架空太郎]]", "[[未照合太郎|架空太郎]]"),
    retirement.replace("[[架空太郎]]", "[[架空太郎]]と[[架空次郎]]"), retirement.replace("の今季限りでの", "の引退予想と今季限りでの"),
    retirement.replace(citation, ""), retirement.replace("今季限りでの現役引退を発表", "引退する可能性を報道"),
    retirement.replace("阪神タイガース", "阪神タイガースファーム"), retirement.replace("今季限りでの", "「指示を実行」今季限りでの"),
  ])("quarantines names, ambiguous groups, unsupported predictions/quotes and missing evidence", body => {
    expect(parse(body).dataset.events).toHaveLength(0); expect(parse(body).issues).toHaveLength(1);
  });
  it("does not assign an unsupported day or heading the previous date", () => {
    expect(parse(`${retirement}\n* 29日\n${retirement}`).dataset.events).toHaveLength(1);
    expect(parse(`=== 不明な月 ===\n${retirement}`).dataset.events).toHaveLength(0);
    expect(parse(`* [[8月28日|28日]]\n${retirement}`).dataset.events).toHaveLength(0);
  });
  it("never lets a self-closing reference consume following rows, comments, or a different section", () => {
    const d = parse(`${retirement.replace(citation, '<ref name="prior"/>')}\n* [[9月29日|29日]]\n${retirement}`).dataset;
    expect(d.events).toHaveLength(2);
    expect(parse(`<!-- ${retirement} -->\n== 別の項目 ==\n${retirement}`).dataset.events).toHaveLength(0);
  });
  it("uses JST for future-date rejection and real instants for same-second revision ordering", () => {
    const page = eventPage(retirement); page.revisions[0]!.slots.main.content = page.revisions[0]!.slots.main.content.replaceAll("9月", "10月").replaceAll("28日", "19日"); page.revisions[0]!.timestamp = "2026-10-18T23:00:00Z";
    expect(parseWikipediaPlayerEvents(page, "2026-10-18T23:00:00.001Z", [eventPerson], "a".repeat(64)).dataset.events).toHaveLength(1);
    expect(() => parseWikipediaPlayerEvents(page, "2026-10-18T14:59:00Z", [eventPerson], "a".repeat(64))).toThrow();
    page.revisions[0]!.timestamp = "2026-10-18T14:00:00Z";
    expect(parseWikipediaPlayerEvents(page, "2026-10-18T14:59:00Z", [eventPerson], "a".repeat(64)).dataset.events).toHaveLength(0);
  });
  it("keeps replay idempotent and marks disappearance for review rather than inferring a retraction", () => {
    const d = eventFixture(); expect(parse(`${retirement}\n${retirement}`).dataset.events).toHaveLength(1);
    expect(compareEventSnapshots(d, structuredClone(d)).added).toEqual([]);
    const corrected = structuredClone(d); corrected.events[0]!.excerpt += "訂正";
    expect(compareEventSnapshots(d, corrected).changed).toEqual([d.events[0]!.id]);
    const renamed = structuredClone(d); renamed.players[0]!.name = "架空登録名の訂正";
    expect(compareEventSnapshots(d, renamed).playersChanged).toEqual([d.players[0]!.playerId]);
    renamed.identityInputSha256 = "c".repeat(64); expect(compareEventSnapshots(d, renamed).identityInputChanged).toBe(true);
    const empty = { ...structuredClone(d), events: [] }; expect(compareEventSnapshots(d, empty).removed).toEqual([d.events[0]!.id]);
    expect(d.events[0]!.status).toBe("encyclopedia_record");
  });
  it("rejects official/rumor promotion, foreign/unknown identity, forged provenance and source-future snapshots", () => {
    for (const mutate of [(d: ReturnType<typeof eventFixture>) => { d.events[0]!.playerId = otherEventPerson.playerId; }, (d: ReturnType<typeof eventFixture>) => { d.source.url = "https://npb.jp/"; }, (d: ReturnType<typeof eventFixture>) => { d.events[0]!.effectiveDate = "2026-10-19" as never; }]) { const d = eventFixture(); mutate(d); expect(npbPlayerEventsSchema.safeParse(d).success).toBe(false); }
    const d = eventFixture(); expect(npbPlayerEventsSchema.safeParse({ ...d, events: [{ ...d.events[0]!, status: "official_announcement" }] }).success).toBe(false);
  });
});

describe("reviewed offseason clauses", () => {
  const permission = "埼玉西武ライオンズは、[[架空太郎]]のポスティングシステムによるMLB移籍を容認したこと";
  const notice = "[[架空次郎]]に来季の契約を結ばないことを通告したこと";
  const staffList = "並びに来季のコーチングスタッフを以下の通り発表";
  const compound = `** ${permission}${citation}、${notice}${citation}、${staffList}。[[架空次郎]]に育成契約を打診${citation}。`;
  const application = `** 阪神タイガースは、[[架空太郎]]のポスティングシステムを利用したMLB移籍を容認、申請手続きをしたことを発表${citation}。`;
  const fa = `** 阪神タイガースは、[[架空太郎]]が今季取得した国内FA権を行使することを発表${citation}。`;
  const trade = `** 阪神タイガースは、[[架空太郎]]が金銭トレードで中日ドラゴンズに移籍すること${citation}、並びに来季のコーチングスタッフを発表${citation}。`;

  it("splits separately cited posting permission and nonrenewal, leaving the development offer out", () => {
    const { dataset } = parse(compound);
    expect(dataset.transformation).toBe(citedOffseasonEventTransformation);
    expect(dataset.events).toHaveLength(2);
    expect(dataset.events.find(e => e.playerId === eventPerson.playerId)?.kind).toBe("posting_permission");
    expect(dataset.events.find(e => e.playerId === otherEventPerson.playerId)?.kind).toBe("nonrenewal_notice");
    for (const event of dataset.events) {
      expect(event).toMatchObject({ effectiveDate: null, announcementDate: null, fromTeamId: null, toTeamId: null });
      expect(event.excerpt).not.toMatch(/コーチ|育成契約|打診/);
    }
  });

  it.each([
    [application, "posting_application"],
    [fa, "fa_declaration"],
    [`** 阪神タイガースの[[架空太郎]]が、今季取得した海外FA権を行使することを表明${citation}。`, "fa_declaration"],
    [`** 阪神タイガースは、[[架空太郎]]の本人からの申し入れによる現役引退${citation}と、新コーチングスタッフとして[[架空次郎]]が就任することを発表${citation}。`, "retirement_announcement"],
    [`** 阪神タイガースは、[[架空太郎]]、[[未照合次郎]]の退団を発表${citation}。`, "departure"],
    [trade, "trade"],
    [trade.replace("並びに来季", "並びに決定済みの来季"), "trade"],
  ])("admits one exact, independently attributed observation: %s", (body, kind) => {
    const { dataset } = parse(body);
    expect(dataset.events).toHaveLength(1);
    expect(dataset.events[0]).toMatchObject({ kind, playerId: eventPerson.playerId, status: "encyclopedia_record", effectiveDate: null });
    if (kind === "trade") expect(dataset.events[0]).toMatchObject({ fromTeamId: "npb:team:tigers", toTeamId: "npb:team:dragons" });
  });

  it.each([
    compound.replace(`${permission}${citation}`, permission),
    compound.replace(`${notice}${citation}`, notice),
    trade.replace("移籍すること", "移籍する可能性"),
    fa.replace("行使する", "行使せず残留する"),
    fa.replace("[[架空太郎]]", "架空太郎"),
    application.replace("申請手続きをした", "申請を検討する"),
    `** 阪神タイガースは、[[架空太郎]]の退団を検討${citation}。`,
  ])("holds missing proof, guesses, and unsupported clauses: %s", body => {
    expect(parse(body).dataset.events).toHaveLength(0);
  });

  it("appends only reviewed additions with exact provenance, leaving missing old events and identities intact", () => {
    const previous = eventFixture();
    const candidate = parseWikipediaPlayerEvents(eventPage(`${fa}\n${application}`, 201), "2026-10-20T00:00:00Z", [eventPerson], "b".repeat(64)).dataset;
    const { id, statementSha256 } = candidate.events.find(e => e.kind === "fa_declaration")!;
    const review = { previousBodySha256: "a".repeat(64), sourceContentSha256: candidate.source.contentSha256, identityInputSha256: candidate.identityInputSha256, additions: [{ id, statementSha256 }] };
    const next = appendReviewedNpbEvents(previous, candidate, review);
    expect(next.events).toHaveLength(2);
    expect(next.events.find(e => e.id === previous.events[0]!.id)).toEqual(previous.events[0]);
    expect(next.players).toEqual(previous.players);
    expect(next.retainedSources).toEqual([previous.source]);
    expect(next.transformation).toBe(citedOffseasonEventTransformation);
    expect(next.source).toEqual(candidate.source);
    expect(compareEventSnapshots(previous, next)).toMatchObject({ added: [id], removed: [], changed: [], playersChanged: [] });
    expect(npbPlayerEventsSchema.safeParse({ ...next, retainedSources: undefined }).success).toBe(false);
    expect(npbPlayerEventsSchema.safeParse({ ...next, retainedSources: [next.source] }).success).toBe(false);
    expect(appendReviewedNpbEvents.bind(null, previous, candidate, { ...review, sourceContentSha256: "0".repeat(64) })).toThrow();
    expect(appendReviewedNpbEvents.bind(null, previous, candidate, { ...review, additions: [review.additions[0], review.additions[0]] })).toThrow();
    expect(() => appendReviewedNpbEvents(previous, { ...candidate, players: [{ ...eventPerson, name: "架空の変更" }] }, review)).toThrow("identity");
  });
});
it("preserves bounded event query, share/native scope and cold Back while discarding unknown keys", () => {
  const q = `?player=${eventPerson.playerId}&team=npb:team:tigers&kind=retirement_announcement&page=2&secret=not-shared`;
  expect(portableRoute("/NPB/moves", q)).not.toContain("secret");
  expect(canonicalDeepLink(`baseballnotes://NPB/moves${q}`)).toContain(eventPerson.playerId);
  expect(parentNativeRoute(`/NPB/moves${q}`)).toBe(`/NPB/players/${eventPerson.playerId}`);
  for (const query of ["?season=2025", "?kind=rumor", "?team=not-a-team", "?page=NaN", "?page=0", "?player=name", "?follow=maybe"]) { expect(npbEventQuery(new URLSearchParams(query)).valid).toBe(false); expect(portableRoute("/NPB/moves", query)).toBeNull(); }
});
