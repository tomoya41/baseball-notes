import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { migrateData, openDataClient, type DataClient } from "../src/data/database";
import { parseNf3Standings } from "../src/data/npb-nf3";
import { checkPublishedNpbFreshness, diagnoseNpbIngestion, evaluateNpbDailyHealth,
  expectedNpbEffectiveDate, freshnessDeadlinePassed, inspectLatestScheduledAction, failsRequiredNpbHealth,
  type DayRunHealth, type IngestionHealth, type PublishedFreshness } from "../src/data/npb-freshness";
import type { NpbLatestStandings } from "../src/domain/standings";
import { canRetainNpbSnapshot, diagnoseNpbCollection, planNpbCalendar, type inspectNpbCalendar } from "../src/data/npb-season-lifecycle";

const fixture=readFileSync(fileURLToPath(new URL("./fixtures/nf3/standings.html",import.meta.url)),"utf8");
const now=new Date("2026-09-26T03:17:00Z"); // 12:17 JST
const at="2026-09-26T00:00:00Z";
const clients:DataClient[]=[];
afterEach(()=>{for(const client of clients.splice(0)) client.close();});

function payload(date:string):NpbLatestStandings {
  const standings=parseNf3Standings(fixture,date,at);
  return {schemaVersion:1,league:"NPB",throughDate:date,effectiveDate:date,generatedAt:at,
    collectedAt:at,sourceUpdatedAt:null,sourceKey:"nf3",attribution:"nf3",
    teams:Object.fromEntries(standings.map((row)=>[row.teamId,{name:row.teamId,short:row.teamId}])),standings};
}
function response(value:unknown,status=200):typeof fetch {
  return (async()=>new Response(JSON.stringify(value),{status})) as typeof fetch;
}
function day(overrides:Partial<DayRunHealth>={}):DayRunHealth {
  return {runId:"run",targetDate:"2026-09-25",trigger:"scheduled",dayStatus:"complete",
    operationalStatus:"succeeded",finalGames:6,completeGames:6,partialGames:0,failedGames:0,
    batterRows:180,pitcherRows:60,backupStatus:"exported",finishedAt:at,...overrides};
}
function ingestion(run:DayRunHealth|null=day()):IngestionHealth {
  return {latestScheduledRun:run,latestDayRun:run,savedSnapshotDayRun:run,targetDayRun:run,
    latestSuccessfulTargetDate:run?.targetDate??null,latestStandingsDate:"2026-09-25"};
}
function fresh():PublishedFreshness {
  return {status:"fresh",expectedEffectiveDate:"2026-09-25",publishedEffectiveDate:"2026-09-25",
    checkedAtUtc:now.toISOString(),checkedAtJst:"2026-09-26 12:17:00",deadlineHourJst:12,
    deadlinePassed:true,httpStatus:200,error:null};
}

describe("outside-calendar operational retention (not Current freshness or Gate proof)", () => {
  const f: PublishedFreshness = { ...fresh(), status: "stale", expectedEffectiveDate: "2026-10-13", publishedEffectiveDate: "2026-10-12" };
  const run = day({ targetDate: "2026-10-12", dayStatus: "no_games", finalGames: 0, completeGames: 0, backupStatus: "pending" });
  const i: IngestionHealth = { ...ingestion(run), targetDayRun: null, latestSuccessfulTargetDate: "2026-10-12", latestStandingsDate: "2026-10-12" };
  const action = { runId: 1, startedAt: at, conclusion: "success", url: "https://example.test/run", inferredTargetDate: "2026-10-13", encryptedBackupArtifact: "missing" as const, calendarSkipArtifact: "present" as const };
  const lifecycle: Awaited<ReturnType<typeof inspectNpbCalendar>> = { calendar: planNpbCalendar("daily", "2026-10-13"), latestSavedGameDate: "2026-10-08", targetGames: 0, pendingSavedGames: 9, seasonEndConfirmed: false, metadataReviewRequired: false };
  it("recognizes an independently saved snapshot without changing stale, pending coverage or health", () => {
    expect(canRetainNpbSnapshot(f, i, action, lifecycle)).toBe(true);
    expect(evaluateNpbDailyHealth(f, i, action).health).toBe("unhealthy");
    expect(failsRequiredNpbHealth(evaluateNpbDailyHealth(f, i, action))).toBe(true);
    expect(f.status).toBe("stale"); expect(lifecycle.pendingSavedGames).toBe(9);
  });
  it("uses the Day for the saved snapshot when an older repair ran more recently", () => {
    const afterRepair = { ...i, latestDayRun: day({ targetDate: "2026-09-28", trigger: "repair" }) };
    expect(canRetainNpbSnapshot(f, afterRepair, action, lifecycle)).toBe(true);
    expect(canRetainNpbSnapshot(f, { ...afterRepair, savedSnapshotDayRun: null }, action, lifecycle)).toBe(false);
  });
  it.each(["fresh", "future_date", "unreachable", "invalid_payload"] as const)("never waives %s checks", status => {
    expect(canRetainNpbSnapshot({ ...f, status }, i, action, lifecycle)).toBe(false);
  });
  it("refuses missing DB/HTTP evidence, publication mismatch, newer fixtures and incomplete latest Day", () => {
    expect(canRetainNpbSnapshot(f, null, action, lifecycle)).toBe(false);
    expect(canRetainNpbSnapshot(f, i, null, lifecycle)).toBe(false);
    expect(canRetainNpbSnapshot(f, i, action, null)).toBe(false);
    expect(canRetainNpbSnapshot({ ...f, publishedEffectiveDate: "2026-10-11" }, i, action, lifecycle)).toBe(false);
    expect(canRetainNpbSnapshot(f, i, action, { ...lifecycle, targetGames: 1 })).toBe(false);
    expect(canRetainNpbSnapshot(f, i, action, { ...lifecycle, latestSavedGameDate: "2026-10-14" })).toBe(false);
    expect(canRetainNpbSnapshot(f, { ...i, savedSnapshotDayRun: { ...run, dayStatus: "partial", partialGames: 1 } }, action, lifecycle)).toBe(false);
    expect(canRetainNpbSnapshot(f, { ...i, savedSnapshotDayRun: { ...run, targetDate: "2026-10-13", operationalStatus: "failed" } }, action, lifecycle)).toBe(false);
  });
  it("does not waive collection/backup/delivery failures or change in-season checks", () => {
    expect(canRetainNpbSnapshot(f, i, { ...action, conclusion: "failure" }, lifecycle)).toBe(false);
    expect(canRetainNpbSnapshot(f, i, { ...action, inferredTargetDate: "2026-10-12" }, lifecycle)).toBe(false);
    expect(canRetainNpbSnapshot(f, i, { ...action, calendarSkipArtifact: "missing" }, lifecycle)).toBe(false);
    expect(canRetainNpbSnapshot(f, { ...i, savedSnapshotDayRun: day({ targetDate: "2026-10-12", backupStatus: "failed" }) }, action, lifecycle)).toBe(false);
    expect(canRetainNpbSnapshot(f, i, action, { ...lifecycle, calendar: planNpbCalendar("daily", "2026-10-07") })).toBe(false);
  });
  it("reports a confirmed skip separately while preserving the required stale failure", () => {
    const collection = diagnoseNpbCollection(f.expectedEffectiveDate, action, lifecycle);
    expect(collection).toBe("calendar_skip_verified");
    const summary = evaluateNpbDailyHealth(f, i, action, collection);
    expect(summary).toMatchObject({ health: "unhealthy", likelyFault: null, freshness: { status: "stale" } });
    expect(summary.warnings).toContain("No target Day run (verified outside-calendar skip)");
    expect(failsRequiredNpbHealth(summary)).toBe(true);
    expect(evaluateNpbDailyHealth({ ...f, publishedEffectiveDate: "2026-10-11" }, i, action, collection).likelyFault).toBe("publish");
    for (const status of ["unreachable", "invalid_payload"] as const)
      expect(evaluateNpbDailyHealth({ ...f, status }, i, action, collection).likelyFault).toBe("delivery");
    expect(evaluateNpbDailyHealth(f, { ...i, targetDayRun: day({ operationalStatus: "failed" }) }, action, collection).likelyFault).toBe("collector");
  });
  it("keeps a delayed outside-calendar attempt inconclusive without waiving stale or hiding publication lag", () => {
    const olderAction = { ...action, inferredTargetDate: "2026-10-12" };
    const collection = diagnoseNpbCollection(f.expectedEffectiveDate, olderAction, lifecycle);
    const summary = evaluateNpbDailyHealth(f, i, olderAction, collection);
    expect(summary).toMatchObject({ collectionStatus: "calendar_skip_unverified", likelyFault: "unknown",
      health: "unhealthy", freshness: { status: "stale" } });
    expect(summary.warnings).toContain("Outside-calendar skip not verified for the target date");
    expect(failsRequiredNpbHealth(summary)).toBe(true);
    expect(canRetainNpbSnapshot(f, i, olderAction, lifecycle)).toBe(false);
    expect(evaluateNpbDailyHealth({ ...f, publishedEffectiveDate: "2026-10-11" }, i, olderAction, collection).likelyFault).toBe("publish");
    const failedAction = { ...action, conclusion: "failure" };
    expect(evaluateNpbDailyHealth(f, i, failedAction, diagnoseNpbCollection(f.expectedEffectiveDate, failedAction, lifecycle)))
      .toMatchObject({ collectionStatus: "scheduled_failure", likelyFault: "collector", health: "unhealthy" });
  });
  it("requires evidence from the right run and a DB calendar without conflicting fixtures", () => {
    const diagnose = (run: Parameters<typeof diagnoseNpbCollection>[1], db = lifecycle) =>
      diagnoseNpbCollection(f.expectedEffectiveDate, run, db);
    expect(diagnose(null)).toBe("calendar_skip_unverified");
    expect(diagnose({ ...action, calendarSkipArtifact: "missing" })).toBe("calendar_skip_unverified");
    expect(diagnose({ ...action, calendarSkipArtifact: "unavailable" })).toBe("calendar_skip_unverified");
    expect(diagnose({ ...action, encryptedBackupArtifact: "present" })).toBe("calendar_skip_unverified");
    expect(diagnose({ ...action, inferredTargetDate: "2026-10-12" })).toBe("calendar_skip_unverified");
    expect(diagnose({ ...action, conclusion: null })).toBe("calendar_skip_unverified");
    expect(diagnose({ ...action, conclusion: "failure" })).toBe("scheduled_failure");
    expect(diagnose(action, { ...lifecycle, targetGames: 1 })).toBe("calendar_review_required");
    expect(diagnose(action, { ...lifecycle, metadataReviewRequired: true })).toBe("calendar_review_required");
    expect(diagnose(action, { ...lifecycle, calendar: planNpbCalendar("daily", "2026-10-08") })).toBe("daily_collection_expected");
    expect(diagnoseNpbCollection(f.expectedEffectiveDate, action, null)).toBe("unverified");
  });
});

describe("NPB published freshness",()=>{
  it("uses JST across the UTC boundary and accepts delayed execution",()=>{
    expect(expectedNpbEffectiveDate(new Date("2026-09-25T16:00:00Z"))).toBe("2026-09-25");
    expect(expectedNpbEffectiveDate(now)).toBe("2026-09-25");
    expect(freshnessDeadlinePassed(new Date("2026-09-26T02:59:59Z"),12)).toBe(false);
    expect(freshnessDeadlinePassed(now,12)).toBe(true);
    expect(()=>freshnessDeadlinePassed(now,24)).toThrow(/deadline hour/);
  });
  it("checks actual JSON and bypasses intermediary cache",async()=>{
    let requested="";let cache="";
    const request=(async(input:RequestInfo|URL,init?:RequestInit)=>{
      requested=String(input);cache=String(init?.cache);
      return new Response(JSON.stringify(payload("2026-09-25")));
    }) as typeof fetch;
    const result=await checkPublishedNpbFreshness("https://example.test/latest.json",{now,request});
    expect(result).toMatchObject({status:"fresh",expectedEffectiveDate:"2026-09-25",
      publishedEffectiveDate:"2026-09-25",deadlinePassed:true});
    expect(requested).toContain("npb_freshness_check=");
    expect(cache).toBe("no-store");
  });
  it("separates stale, future, missing date, invalid JSON and HTTP failure",async()=>{
    const check=(request:typeof fetch)=>checkPublishedNpbFreshness("https://example.test/latest.json",{now,request});
    expect((await check(response(payload("2026-09-24")))).status).toBe("stale");
    expect((await check(response(payload("2026-09-26")))).status).toBe("future_date");
    const missing={...payload("2026-09-25"),effectiveDate:undefined};
    expect((await check(response(missing))).status).toBe("invalid_payload");
    expect((await check((async()=>new Response("broken json")) as typeof fetch)).status).toBe("invalid_payload");
    expect((await check(response({},503))).status).toBe("unreachable");
    expect((await check((async()=>{throw new Error("offline");}) as typeof fetch)).status).toBe("unreachable");
  });
});

describe("NPB daily health",()=>{
  const backedUpAction = { runId: 42, startedAt: at, conclusion: "success", url: "https://example.test/42",
    inferredTargetDate: "2026-09-25", encryptedBackupArtifact: "present" as const, calendarSkipArtifact: "missing" as const };
  it("keeps freshness and completeness separate",()=>{
    expect(evaluateNpbDailyHealth(fresh(),ingestion(),backedUpAction).health).toBe("healthy");
    expect(evaluateNpbDailyHealth(fresh(),ingestion(day({dayStatus:"partial",completeGames:5,partialGames:1})),backedUpAction).health).toBe("warning");
    expect(evaluateNpbDailyHealth(fresh(),ingestion(day({backupStatus:"failed",operationalStatus:"completed_with_warning"})),backedUpAction).health).toBe("warning");
    expect(evaluateNpbDailyHealth({...fresh(),status:"stale",publishedEffectiveDate:"2026-09-24"},ingestion()).health).toBe("unhealthy");
    expect(evaluateNpbDailyHealth({...fresh(),status:"stale"},ingestion()).likelyFault).toBe("publish");
    expect(evaluateNpbDailyHealth({...fresh(),status:"stale"},{...ingestion(),latestStandingsDate:"2026-09-24"}).likelyFault).toBe("collector");
    expect(evaluateNpbDailyHealth({...fresh(),status:"stale",deadlinePassed:false},ingestion()).health).toBe("warning");
  });
  it("treats a no-games day as healthy without a Fact backup",()=>{
    expect(evaluateNpbDailyHealth(fresh(),ingestion(day({dayStatus:"no_games",finalGames:0,
      completeGames:0,batterRows:0,pitcherRows:0,backupStatus:"pending"}))).health).toBe("healthy");
  });
  it.each([
    [null, "unverified"],
    [{ ...backedUpAction, inferredTargetDate: "2026-09-24" }, "unverified"],
    [{ ...backedUpAction, encryptedBackupArtifact: "missing" }, "missing"],
    [{ ...backedUpAction, encryptedBackupArtifact: "unavailable" }, "unavailable"],
  ] as const)("requires target-day backup evidence for scheduled finals (%j)", (action, expected) => {
    const summary = evaluateNpbDailyHealth(fresh(), ingestion(), action);
    expect(summary).toMatchObject({ health: "warning", targetEncryptedBackupArtifact: expected,
      warnings: [`Scheduled encrypted backup Artifact: ${expected}`], freshness: { status: "fresh" } });
    expect(failsRequiredNpbHealth(summary)).toBe(true);
  });
  it("keeps a manual export separate from scheduled backup evidence", () => {
    expect(evaluateNpbDailyHealth(fresh(), ingestion(day({ trigger: "manual" })), null)).toMatchObject({
      health: "healthy", targetEncryptedBackupArtifact: "unverified",
    });
  });
  it("reads day-run metadata from SQLite without changing it",async()=>{
    const client=openDataClient("file::memory:");clients.push(client);await migrateData(client);
    await client.execute({sql:`INSERT INTO npb_day_runs VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      args:["run","2026-09-25","scheduled",at,at,"complete","succeeded",6,6,6,0,0,180,60,0,286,0,"exported",null]});
    const result=await diagnoseNpbIngestion(client,"2026-09-25");
    expect(result.targetDayRun).toMatchObject({trigger:"scheduled",dayStatus:"complete",batterRows:180,pitcherRows:60});
    expect(result.latestSuccessfulTargetDate).toBe("2026-09-25");
    expect(result.latestStandingsDate).toBeNull();
    expect(result.savedSnapshotDayRun).toBeNull();
  });
  it("reads the latest attempt for the saved standings date independently of backfills and the target day", async () => {
    const client = openDataClient("file::memory:");
    clients.push(client);
    await migrateData(client);
    await client.execute({sql:"INSERT INTO standings_daily VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      args:["2026-10-12",2026,"NPB","Central","npb:team:tigers",1,10,2,0,12,0.833,0,0,"nf3",at,at]});
    const insertDay = async (id: string, date: string, trigger: string, finishedAt: string, operationalStatus: string) =>
      client.execute({sql:"INSERT INTO npb_day_runs VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        args:[id,date,trigger,finishedAt,finishedAt,"no_games",operationalStatus,0,0,0,0,0,0,0,0,0,0,"pending",null]});
    expect(await diagnoseNpbIngestion(client,"2026-11-12")).toMatchObject({
      latestStandingsDate:"2026-10-12",savedSnapshotDayRun:null,
    });
    await insertDay("saved","2026-10-12","scheduled","2026-10-13T00:00:00Z","succeeded");
    await insertDay("repair","2026-09-28","repair","2026-10-14T00:00:00Z","succeeded");
    expect(await diagnoseNpbIngestion(client,"2026-11-12")).toMatchObject({
      latestDayRun:{runId:"repair"},savedSnapshotDayRun:{runId:"saved"},targetDayRun:null,latestSuccessfulTargetDate:"2026-10-12",
    });
    await insertDay("failed","2026-10-12","manual","2026-10-15T00:00:00Z","failed");
    expect(await diagnoseNpbIngestion(client,"2026-11-12")).toMatchObject({
      savedSnapshotDayRun:{runId:"failed",operationalStatus:"failed"},latestSuccessfulTargetDate:"2026-10-12",
    });
  });
  it("finds the scheduled Action and its encrypted Artifact",async()=>{
    const request=(async(input:RequestInfo|URL)=>new Response(JSON.stringify(String(input).includes("/artifacts?") ?
      {artifacts:[{name:"npb-facts-encrypted-42",expired:false}]} :
      {workflow_runs:[{id:42,run_attempt:1,run_started_at:"2026-09-26T00:00:00Z",conclusion:"success",html_url:"https://example.test/42"}]}))) as typeof fetch;
    expect(await inspectLatestScheduledAction("owner/repo",undefined,request)).toMatchObject({runId:42,
      inferredTargetDate:"2026-09-25",encryptedBackupArtifact:"present",calendarSkipArtifact:"missing"});
  });
  it.each([
    ["npb-daily-calendar-skip-2026-09-25-2", false, "present"],
    ["npb-daily-calendar-skip-2026-09-24-2", false, "missing"],
    ["npb-daily-calendar-skip-2026-09-25-2", true, "missing"],
    ["npb-daily-calendar-skip-2026-09-25-1", false, "missing"],
    ["npb-daily-lifecycle", false, "missing"],
  ] as const)("checks dated calendar skip artifact %s (expired: %s)", async (name, expired, expected) => {
    const request: typeof fetch = async input => Response.json(String(input).includes("/artifacts?") ?
      { artifacts: [{ name, expired }] } :
      { workflow_runs: [{ id: 42, run_attempt: 2, run_started_at: "2026-09-26T00:00:00Z", conclusion: "success", html_url: "https://example.test/42" }] });
    expect(await inspectLatestScheduledAction("owner/repo", undefined, request)).toMatchObject({
      encryptedBackupArtifact: "missing", calendarSkipArtifact: expected,
    });
  });
  it("authenticates both scheduled-run and artifact evidence requests without exposing the token", async () => {
    const headers: string[] = [];
    const request = (async (input: RequestInfo | URL, options?: RequestInit) => {
      headers.push(new Headers(options?.headers).get("Authorization") ?? "");
      return new Response(JSON.stringify(String(input).includes("/artifacts?") ?
        { artifacts: [{ name: "npb-facts-encrypted-42", expired: false }] } :
        { workflow_runs: [{ id: 42, run_started_at: "2026-09-26T00:00:00Z", conclusion: "success", html_url: "https://example.test/42" }] }));
    }) as typeof fetch;
    const result = await inspectLatestScheduledAction("owner/repo", "fixture-token", request);
    expect(headers).toEqual(["Bearer fixture-token", "Bearer fixture-token"]);
    expect(result).toMatchObject({ runId: 42, encryptedBackupArtifact: "present" });
    expect(JSON.stringify(result)).not.toContain("fixture-token");
  });
});
