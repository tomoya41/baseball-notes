// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/app/platform", () => ({ isAndroid: () => false }));
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.resetModules(); });
function environment(waiting = true) {
  const worker = Object.assign(new EventTarget(), { state: "installed", postMessage: vi.fn() });
  const registration = Object.assign(new EventTarget(), { waiting: waiting ? worker : null, installing: null, active: { state: "activated" }, update: vi.fn().mockResolvedValue(undefined) });
  const container = Object.assign(new EventTarget(), { controller: {}, register: vi.fn().mockResolvedValue(registration) });
  return { worker, registration, container: container as unknown as ServiceWorkerContainer };
}
describe("Web app update consent", () => {
  it("preserves URL/state until explicit update, handles another tab, and bounds update checks", async () => {
    vi.useFakeTimers(); const mod = await import("../src/app/web-offline"), h = environment(), reload = vi.fn();
    const dispose = await mod.connectWebOffline(h.container, new URL("https://example.test/baseball-notes/"), reload);
    expect(h.container.register).toHaveBeenCalledWith(new URL("https://example.test/baseball-notes/sw.js"), { scope: "/baseball-notes/", updateViaCache: "none" });
    expect(mod.webOfflineState().updateAvailable).toBe(true); expect(h.worker.postMessage).not.toHaveBeenCalled(); expect(reload).not.toHaveBeenCalled();
    window.dispatchEvent(new Event("focus")); expect(h.registration.update).not.toHaveBeenCalled();
    vi.advanceTimersByTime(15 * 60 * 1000); window.dispatchEvent(new Event("focus")); expect(h.registration.update).toHaveBeenCalledOnce();
    h.container.dispatchEvent(new Event("controllerchange")); expect(reload).not.toHaveBeenCalled(); expect(mod.webOfflineState().updateAvailable).toBe(true);
    mod.applyWebUpdate(); expect(reload).toHaveBeenCalledOnce(); dispose();
  });
  it("shows the update action, reloads only after activation, and can retry failed activation", async () => {
    vi.useFakeTimers(); vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const mod = await import("../src/app/web-offline"), { WebAppUpdateNotice } = await import("../src/ui/web-offline"), h = environment(), reload = vi.fn();
    const dispose = await mod.connectWebOffline(h.container, new URL("https://example.test/"), reload);
    const host = document.createElement("div"), root = createRoot(host);
    await act(async () => root.render(<WebAppUpdateNotice />));
    await act(async () => (host.querySelector("button") as HTMLButtonElement).click());
    expect(h.worker.postMessage).toHaveBeenCalledWith({ type: "ACTIVATE_WEB_UPDATE" }); expect(reload).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTime(10000)); expect(host.textContent).toContain("再試行"); expect((host.querySelector("button") as HTMLButtonElement).disabled).toBe(false);
    await act(async () => (host.querySelector("button") as HTMLButtonElement).click());
    h.container.dispatchEvent(new Event("controllerchange")); expect(reload).toHaveBeenCalledOnce(); dispose(); await act(async () => root.unmount());
  });
});

describe("App shell verification and recovery", () => {
  it("coalesces manual checks and lets the user retry a failed check without reloading", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const mod = await import("../src/app/web-offline");
    const { WebOfflineInfo } = await import("../src/ui/web-offline");
    const h = environment(false), reload = vi.fn();
    vi.stubGlobal("navigator", { serviceWorker: h.container, onLine: true });
    const dispose = await mod.connectWebOffline(h.container, new URL("https://example.test/"), reload);
    const host = document.createElement("div"), root = createRoot(host);
    await act(async () => root.render(<WebOfflineInfo />));
    const button = host.querySelector("button")!;
    expect(button.textContent).toContain("アプリの更新を確認");
    let reject!: (error: Error) => void;
    h.registration.update.mockReturnValueOnce(new Promise((_, fail) => { reject = fail; }));
    await act(async () => { button.click(); mod.checkWebUpdate(); });
    expect(button.disabled).toBe(true);
    expect(h.registration.update).toHaveBeenCalledOnce();
    await act(async () => reject(Error("offline")));
    expect(button.disabled).toBe(false);
    expect(host.textContent).toContain("更新を確認できませんでした");
    expect(mod.webOfflineState().ready).toBe(true);
    await act(async () => button.click());
    expect(host.textContent).toContain("新しいバージョンは見つかりませんでした");
    expect(reload).not.toHaveBeenCalled();
    await act(async () => root.unmount());
    dispose();
  });

  it("keeps the active shell usable if an installation fails after update() resolves", async () => {
    const mod = await import("../src/app/web-offline"), h = environment(false), reload = vi.fn();
    const dispose = await mod.connectWebOffline(h.container, new URL("https://example.test/"), reload);
    h.registration.update.mockImplementationOnce(async () => {
      Object.assign(h.registration, { installing: h.worker });
      h.worker.state = "installing";
      h.registration.dispatchEvent(new Event("updatefound"));
    });
    mod.checkWebUpdate();
    await Promise.resolve();
    expect(mod.webOfflineState().check).toBe("installing");
    h.registration.installing = null;
    h.worker.state = "redundant";
    h.worker.dispatchEvent(new Event("statechange"));
    expect(mod.webOfflineState()).toMatchObject({ check: "error", ready: true, updateAvailable: false });
    mod.applyWebUpdate();
    expect(reload).not.toHaveBeenCalled();
    const next = environment().worker;
    h.registration.waiting = next;
    mod.checkWebUpdate();
    await Promise.resolve();
    expect(mod.webOfflineState().updateAvailable).toBe(true);
    expect(next.postMessage).not.toHaveBeenCalled();
    mod.applyWebUpdate();
    mod.applyWebUpdate();
    expect(next.postMessage).toHaveBeenCalledOnce();
    dispose();
  });

  it("keeps the old tab's reload action when another tab activates the new worker", async () => {
    const mod = await import("../src/app/web-offline"), h = environment(false), reload = vi.fn();
    const dispose = await mod.connectWebOffline(h.container, new URL("https://example.test/"), reload);
    Object.assign(h.registration, { installing: h.worker });
    h.worker.state = "installing";
    h.registration.dispatchEvent(new Event("updatefound"));
    h.registration.installing = null;
    h.worker.state = "installed";
    h.registration.waiting = h.worker;
    h.worker.dispatchEvent(new Event("statechange"));
    h.registration.waiting = null;
    h.container.dispatchEvent(new Event("controllerchange"));
    h.worker.state = "activated";
    h.worker.dispatchEvent(new Event("statechange"));
    expect(mod.webOfflineState().updateAvailable).toBe(true);
    expect(reload).not.toHaveBeenCalled();
    mod.applyWebUpdate();
    expect(reload).toHaveBeenCalledOnce();
    expect(h.worker.postMessage).not.toHaveBeenCalled();
    dispose();
  });

  it("shares the resume interval across visibility, focus, and network changes", async () => {
    vi.useFakeTimers();
    const mod = await import("../src/app/web-offline"), h = environment(false);
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    const dispose = await mod.connectWebOffline(h.container, new URL("https://example.test/"), vi.fn());
    vi.advanceTimersByTime(15 * 60 * 1000);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(h.registration.update).not.toHaveBeenCalled();
    visibility.mockReturnValue("visible");
    document.dispatchEvent(new Event("visibilitychange"));
    await Promise.resolve();
    window.dispatchEvent(new Event("online"));
    window.dispatchEvent(new Event("focus"));
    expect(h.registration.update).toHaveBeenCalledOnce();
    dispose();
    vi.advanceTimersByTime(15 * 60 * 1000);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(h.registration.update).toHaveBeenCalledOnce();
    visibility.mockRestore();
  });

  it("does not call update while offline or after disposal", async () => {
    const mod = await import("../src/app/web-offline"), h = environment(false);
    vi.stubGlobal("navigator", { onLine: false });
    const dispose = await mod.connectWebOffline(h.container, new URL("https://example.test/"), vi.fn());
    mod.checkWebUpdate();
    expect(mod.webOfflineState().check).toBe("error");
    dispose();
    vi.stubGlobal("navigator", { onLine: true });
    mod.checkWebUpdate();
    expect(h.registration.update).not.toHaveBeenCalled();
  });
});
