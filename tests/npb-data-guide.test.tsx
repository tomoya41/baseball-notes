// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, useLocation } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { NpbDataGuide, NpbHomeShortcuts } from "../src/ui/npb-data-guide";

function directory(find: string) {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(<MemoryRouter initialEntries={["/NPB/explore?find=" + encodeURIComponent(find)]}>
    <NpbDataGuide />
  </MemoryRouter>);
  return host;
}

it("uses direct, labelled Home links present in the NPB directory", () => {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(<MemoryRouter><NpbHomeShortcuts /></MemoryRouter>);
  expect(host.querySelector(".guide-heading a")?.getAttribute("href")).toBe("/NPB/explore");
  const paths = [...host.querySelectorAll(".guide-grid a")].map(link => {
    expect(link.querySelector("strong")?.textContent).toBeTruthy();
    expect(link.querySelector("small")?.textContent).toBeTruthy();
    expect(link.querySelector("svg[aria-hidden=true]")).not.toBeNull();
    return link.getAttribute("href");
  });
  expect(paths).toEqual(["/NPB/schedule", "/NPB/schedule?view=international", "/NPB/compare", "/NPB/teams", "/NPB/records", "/NPB/moves"]);
  const all = [...directory("").querySelectorAll("a")].map(a => a.getAttribute("href"));
  expect(all).toEqual(expect.arrayContaining(paths));
  expect(new Set(all).size).toBe(all.length);
});

it.each([[" Ｏｐｓ ", "OPS"], ["防御率", "ERA"], ["打率", "AVG"]])("opens the requested metric for %s", (term, code) => {
  const links = [...directory(term).querySelectorAll("a")].map(a => a.getAttribute("href"));
  expect(links).toContain("/NPB/glossary?q=" + code);
  expect(links).toContain("/NPB/team-compare?metric=" + code);
  if (code === "ERA") expect(links).toContain("/NPB/compare?role=pitching");
});

it("distinguishes tournament, cohort, unavailable and no-match searches", () => {
  const years = [...directory("ｗｂｃ").querySelectorAll("a")].map(link => new URL(link.href).searchParams.get("tournament"));
  expect(years).toContain("international:tournament:wbc:2026");
  expect(years).toContain("international:tournament:wbc:2023");
  expect(directory("WBC2023").querySelector("a")?.getAttribute("href")).toBe("/NPB/schedule?view=international&tournament=international%3Atournament%3Awbc%3A2023");
  expect(directory("プレミア12 2027").textContent).toContain("公式情報・収録状況");
  expect(directory("ドラフト 同期").querySelector("a")?.getAttribute("href")).toContain("cohort=schoolYear");
  expect(directory("オープン戦").querySelector(".soon-badge")?.textContent).toBe("未収録");
  expect(directory("対象外の検索語").querySelector("[role=status]")?.textContent).toBe("該当する機能はありません");
});

it("keeps existing URL conditions on quick search and reset", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  const root = createRoot(host);
  function Address() { return <output>{useLocation().search}</output>; }
  try {
    await act(async () => root.render(<MemoryRouter initialEntries={["/NPB/explore?season=2026"]}>
      <NpbDataGuide /><Address />
    </MemoryRouter>));
    await act(async () => [...host.querySelectorAll("button")].find(b => b.textContent === "WBC")!.click());
    expect(host.querySelector("output")?.textContent).toBe("?season=2026&find=WBC");
    await act(async () => host.querySelector("button")!.click());
    expect(host.querySelector("output")?.textContent).toBe("?season=2026");
  } finally { await act(async () => root.unmount()); vi.unstubAllGlobals(); }
});
