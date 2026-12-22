// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PersonalLibrary, PERSONAL_LIBRARY_KEY } from "../src/application/personal-library";

import { PersonalLibraryProvider } from "../src/ui/library-provider";
import { CollectionDashboard } from "../src/ui/collection-dashboard";
import { MlbTeamCompare, NpbTeamCompare, SeasonCompare } from "../src/ui/team-season-compare";
import { NpbAnalysisResume } from "../src/ui/personal-library";
import { services } from "../src/app/services";
import { HistoricalCompetitionContext } from "../src/ui/historical-competition-context";
const mocks = vi.hoisted(() => ({ historical: vi.fn(), season: vi.fn(), recent: vi.fn(), npbTeam: vi.fn(), mlbTeam: vi.fn(), staticHistorical: vi.fn() }));
vi.mock("../src/app/historical-products", () => ({ readHistoricalProduct: mocks.historical }));
vi.mock("../src/application/explorer-readers", () => ({ readNpbExplorerSeason: mocks.season, readNpbRecentExplorer: mocks.recent }));
vi.mock("../src/application/product-comparison", async importOriginal => ({ ...await importOriginal<typeof import("../src/application/product-comparison")>(), readNpbTeamComparison: mocks.npbTeam, readMlbTeamComparison: mocks.mlbTeam }));
vi.mock("../src/ui/use-mlb-historical", () => ({ useHistoricalStatic: (path: string | null) => mocks.staticHistorical(path) }));
let div: HTMLDivElement, root: Root, store: PersonalLibrary, saved: Map<string, string>;
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, player = `mlb:player:${uuid(1)}`, team = `mlb:team:${uuid(2)}`;
const manifest = { teams: [{ id: team, name: "球団" }], seasons: [2020, 2021, 2025].map(season => ({ season, firstDate: `${season}-04-01`, lastDate: `${season}-09-28`, coverage: "complete" })) };
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true); Object.values(mocks).forEach(m => m.mockReset());
  mocks.staticHistorical.mockReturnValue({ value: { ...manifest, players: [] }, status: "ready" });
  saved = new Map(); let n = 0; store = new PersonalLibrary({ get: async k => saved.get(k) ?? null, set: async (k, v) => { saved.set(k, v); } }, () => Date.now(), () => `local-${++n}`);
  div = document.createElement("div"); document.body.append(div); root = createRoot(div);
  vi.spyOn(services.directory, "findLatestNpb").mockResolvedValue({ effectiveDate: "2026-10-03", players: Array.from({ length: 13 }, (_, i) => ({ playerId: uuid(i + 1), displayName: `選手${i}` })) } as never);
  vi.spyOn(services.product, "catalog").mockResolvedValue({ players: [], teams: [] } as never);
});
afterEach(async () => { await act(async () => root.unmount()); div.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
async function mount(child: ReactNode, path: string) { await act(async () => root.render(<MemoryRouter key={path} initialEntries={[path]}><PersonalLibraryProvider store={store}>{child}</PersonalLibraryProvider></MemoryRouter>)); }
const metric = (v: number) => ({ value: v, status: "complete" });
describe("comparison and collection scope", () => {
  it("keeps unpublished older years unavailable using the selected competition manifest", async () => {
    const c = (await store.createCollection("年度")).collections[0]!; await store.setPlayer(c.id, { league: "MLB", playerId: player }, true);
    await mount(<Routes><Route path="/MLB/library/collections/:collectionId" element={<CollectionDashboard league="MLB" services={services} favorites={[]} />} /></Routes>, `/MLB/library/collections/${c.id}?season=2016&competition=postseason`);
    expect(mocks.staticHistorical).toHaveBeenCalledWith("postseason/manifest.json");
    expect(mocks.historical).not.toHaveBeenCalled();
    expect(div.textContent).toContain("指定の年度・集計対象は未収録");
    expect(div.textContent).toContain("2016年（未収録）");
    expect([...div.querySelectorAll('option')].some(option => option.value === "2017")).toBe(false);
  });
  it("loads Player seasons once and shows true prior-year delta, missing years stay unavailable", async () => {
    mocks.historical.mockResolvedValue({ player: { id: player }, seasonTotals: { "2020": { batting: { OPS: metric(.8), PA: metric(100) } }, "2021": { batting: { OPS: metric(.9), PA: metric(200) } } } });
    await mount(<SeasonCompare league="MLB" manifest={manifest} />, `/MLB/season-compare?entity=${encodeURIComponent(player)}&years=2020,2021,2025`);
    expect(mocks.historical).toHaveBeenCalledOnce(); expect(div.textContent).toContain("+0.100"); expect(div.textContent).toContain("この年度・出場形態の記録なし"); expect(div.textContent).toContain("Career・通算成績ではありません");
    expect([...div.querySelectorAll('a')].find(a => a.textContent?.includes("2021年の保存済み成績"))!.getAttribute("href")).toContain("season=2021");
  });
  it("rejects MLB Current and NPB fake historical before reading a payload", async () => {
    await mount(<SeasonCompare league="MLB" manifest={manifest} />, `/MLB/season-compare?entity=${encodeURIComponent(player)}&years=2026`); expect(div.textContent).toContain("未収録"); expect(mocks.historical).not.toHaveBeenCalled();
    await mount(<SeasonCompare league="NPB" services={services} />, `/NPB/season-compare?entity=${uuid(1)}&years=2025`); expect(mocks.season).not.toHaveBeenCalled();
  });
  it("unchecking all years does not silently reselect six seasons", async () => {
    mocks.historical.mockResolvedValue({ player: { id: player }, seasonTotals: {} }); await mount(<SeasonCompare league="MLB" manifest={manifest} />, `/MLB/season-compare?entity=${encodeURIComponent(player)}&years=2025`);
    await act(async () => [...div.querySelectorAll('input[type=checkbox]')].find(el => (el as HTMLInputElement).checked)!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(div.querySelector('input:checked')).toBeNull(); expect(div.textContent).toContain("未収録");
  });
  it("keeps Postseason Team comparisons in the selected competition", async () => {
    mocks.mlbTeam.mockResolvedValue({ id: team, name: "球団", season: 2025, date: "2025-09-28", coverage: "complete", metrics: { G: metric(3) } });
    await mount(<HistoricalCompetitionContext.Provider value="postseason"><MlbTeamCompare manifest={manifest} /></HistoricalCompetitionContext.Provider>, `/MLB/team-compare?teams=${encodeURIComponent(team)}&season=2025&competition=postseason&view=14`);
    expect(mocks.mlbTeam).toHaveBeenCalledWith(team, "球団", 2025, "postseason", "14"); expect(div.textContent).toContain("POSTSEASON");
  });
  it("separates batting and pitching games, preserves zero and avoids missing workload estimates", async () => {
    const ids = ["npb:team:tigers", "npb:team:giants"];
    vi.mocked(services.product.catalog).mockResolvedValue({ effectiveDate: "2026-10-12", teams: ids.map(teamId => ({ teamId, name: teamId })) } as never);
    mocks.npbTeam.mockResolvedValue(ids.map((id, i) => ({
      id, name: id, season: 2026, date: "2026-10-08", coverage: "partial",
      teamGames: { total: 143, batting: i ? 0 : 141, pitching: 142 },
      metrics: { ...(!i && { OPS: metric(0) }), ERA: { value: 2.82, status: "partial" }, ...(!i && { PA: metric(5349), outsRecorded: metric(3799) }) },
    })));
    const show = (key: string) => mount(<NpbTeamCompare services={services} />, "/NPB/team-compare?teams=" + ids.join(",") + "&metric=" + key);
    const bars = () => [...div.querySelectorAll(".comparison-bar")].map(bar => bar.textContent);
    await show("OPS");
    expect(div.querySelector(".comparison-bar > span")?.textContent).toBe("0.000");
    expect(bars()[0]).toContain("5,349打席打撃記録 141/143試合");
    expect(bars()[1]).toContain("打撃記録 0/143試合");
    expect(bars()[1]).not.toContain("打席");
    await show("ERA");
    expect(bars()[0]).toContain("1,266.1回投球記録 142/143試合一部収録");
    expect(bars()[1]).not.toContain("回");
    await show("runDifference");
    expect(div.querySelector(".team-stat-sample")).toBeNull();
  });
  it("can save the selected NPB clubs even if their current projection is missing a club", async () => {
    const ids = ["npb:team:tigers", "npb:team:giants"];
    vi.mocked(services.product.catalog).mockResolvedValue({ effectiveDate: "2026-10-12", teams: ids.map((teamId, i) => ({ teamId, name: ["阪神", "巨人"][i] })) } as never);
    mocks.npbTeam.mockResolvedValue([{ id: ids[0], name: "阪神", season: 2026, date: "2026-10-08", coverage: "partial", metrics: null }]);
    await mount(<><NpbTeamCompare services={services} /><NpbAnalysisResume /></>, `/NPB/team-compare?teams=${ids.join(",")}&view=14&metric=OPS`);
    expect(div.textContent).toContain("球団比較を読み込めません");
    await act(async () => div.querySelector<HTMLButtonElement>(".library-save button")!.click());
    const name = div.querySelector<HTMLInputElement>(".library-save input")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(name, "阪神と巨人");
      name.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => div.querySelector(".library-save form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    const link = div.querySelector<HTMLAnchorElement>(".my-analysis-resume .player-row")!;
    expect(link.textContent).toContain("球団比較 · 2026年 · 直近14日");
    expect(link.textContent).toContain("阪神と巨人");
    expect(Object.fromEntries(new URL(link.href).searchParams)).toEqual({
      teams: ids.join(","), season: "2026", competition: "regular", view: "14", metric: "runDifference",
    });
  });
  it("uses one NPB bulk projection for a bounded 12-player dashboard and preserves local Favorites", async () => {
    const c = (await store.createCollection("候補")).collections[0]!; for (let n = 1; n <= 13; n++) await store.setPlayer(c.id, { league: "NPB", playerId: uuid(n) }, true);
    mocks.season.mockResolvedValue({ effectiveDate: "2026-10-03", period:{from:"2026-03-27",to:"2026-10-01"}, coverage: { status: "partial" }, players: [{ playerId: uuid(1), batting: { metrics: { PA: metric(100), HR: metric(2), OPS: metric(.8) } } }] });
    const bytes = saved.get(PERSONAL_LIBRARY_KEY); await mount(<Routes><Route path="/NPB/library/collections/:collectionId" element={<CollectionDashboard league="NPB" services={services} favorites={[{ league: "NPB", kind: "player", entityId: uuid(1) } as never]} />} /></Routes>, `/NPB/library/collections/${c.id}`);
    expect(div.querySelectorAll('.collection-watch-row')).toHaveLength(12); expect(mocks.season).toHaveBeenCalledOnce(); expect(mocks.historical).not.toHaveBeenCalled(); expect(saved.get(PERSONAL_LIBRARY_KEY)).toBe(bytes); expect(div.textContent).toContain("★ 選手0"); expect(div.textContent).toContain("一部未確認");
  });
  it("retains collection and shell when cached payloads cannot be read", async () => {
    const c = (await store.createCollection("保存")).collections[0]!; await store.setPlayer(c.id, { league: "NPB", playerId: uuid(1) }, true); mocks.season.mockRejectedValue(Error("offline"));
    await mount(<Routes><Route path="/NPB/library/collections/:collectionId" element={<CollectionDashboard league="NPB" services={services} favorites={[]} />} /></Routes>, `/NPB/library/collections/${c.id}`);
    expect(div.textContent).toContain("保存した選手は維持"); expect((await store.read()).collections[0]!.players).toHaveLength(1);
  });
  it("carries the current Recent window into a Collection comparison", async () => {
    const c = (await store.createCollection("14日")).collections[0]!; for (const n of [1, 2]) await store.setPlayer(c.id, { league: "NPB", playerId: uuid(n) }, true);
    mocks.recent.mockResolvedValue({ effectiveDate: "2026-10-03", period:{from:"2026-09-20",to:"2026-10-03"}, coverage: { status: "partial" }, players: [] });
    await mount(<Routes><Route path="/NPB/library/collections/:collectionId" element={<CollectionDashboard league="NPB" services={services} favorites={[]} />} /></Routes>, `/NPB/library/collections/${c.id}?period=14`);
    for (const el of div.querySelectorAll('input[type=checkbox]')) await act(async () => el.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    const link = [...div.querySelectorAll('a')].find(a => a.textContent?.includes("2人を比較"))!; expect(link.getAttribute("href")).toContain("condition=14d"); expect(link.getAttribute("href")).toContain("season=2026");
  });
});
