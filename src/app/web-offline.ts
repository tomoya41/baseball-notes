import { isAndroid } from "./platform";

type UpdateCheck = "unavailable" | "idle" | "checking" | "installing" | "checked" | "error";
export type WebOfflineState = { ready: boolean; updateAvailable: boolean; applying: boolean; failed: boolean; check: UpdateCheck };
let state: WebOfflineState = { ready: false, updateAvailable: false, applying: false, failed: false, check: "unavailable" };
const listeners = new Set<() => void>();
export const webOfflineState = () => state;
export function subscribeWebOffline(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
function change(patch: Partial<WebOfflineState>) { state = { ...state, ...patch }; listeners.forEach(listener => listener()); }
let apply: (() => void) | undefined;
let checkNow: (() => void) | undefined;
export function applyWebUpdate() { apply?.(); }
export function checkWebUpdate() { checkNow?.(); }

export async function connectWebOffline(container: ServiceWorkerContainer, base: URL, reload: () => void) {
  const registration = await container.register(new URL("sw.js", base), { scope: base.pathname, updateViaCache: "none" });
  let waiting = registration.waiting, hadController = !!container.controller, requested = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false, checking = false;
  let tracked: ServiceWorker | null = null;
  // Another tab can activate a worker before this page has loaded its new scripts.
  // Keep the reload offer through the subsequent "activated" event.
  let reloadPending = false;
  const inspect = (check: UpdateCheck) => change({
    ready: registration.active?.state === "activated",
    updateAvailable: !!waiting || reloadPending, check,
  });
  const watch = (worker: ServiceWorker | null) => {
    tracked?.removeEventListener("statechange", onState);
    tracked = worker;
    tracked?.addEventListener("statechange", onState);
  };
  function onState() {
    const worker = tracked;
    if (!worker) return;
    if (worker.state === "installed" && container.controller) {
      waiting = registration.waiting ?? worker;
      inspect("idle");
    } else if (worker.state === "activated") {
      watch(null);
      if (waiting === worker) waiting = null;
      inspect("idle");
    } else if (worker.state === "redundant") {
      watch(null);
      if (waiting === worker) waiting = null;
      if (!registration.active) change({ failed: true });
      inspect("error");
    }
  }
  const track = () => {
    const worker = registration.installing;
    if (!worker || worker === tracked) return;
    watch(worker);
    change({ check: "installing" });
    onState();
  };
  const controlled = () => {
    clearTimeout(timer);
    if (requested) { reload(); return; }
    if (hadController) { waiting = null; reloadPending = true; }
    hadController = !!container.controller;
    inspect("idle");
  };
  apply = () => {
    if (!state.updateAvailable || requested) return;
    if (!waiting) { reload(); return; }
    requested = true;
    change({ applying: true, failed: false });
    timer = setTimeout(() => { requested = false; change({ applying: false, failed: true }); }, 10000);
    waiting.postMessage({ type: "ACTIVATE_WEB_UPDATE" });
  };
  registration.addEventListener("updatefound", track);
  container.addEventListener("controllerchange", controlled);
  change({ failed: false });
  inspect("idle");
  track();
  let checkedAt = Date.now();
  const check = async () => {
    if (checking || state.applying || state.check === "installing") return;
    if (navigator.onLine === false) { change({ check: "error" }); return; }
    checkedAt = Date.now();
    checking = true;
    change({ check: "checking" });
    try {
      await registration.update();
      if (disposed) return;
      // update() may resolve while the new shell is still being verified.
      track();
      if (state.check === "checking") {
        if (!reloadPending) waiting = registration.waiting;
        inspect(waiting ? "idle" : "checked");
      }
    } catch {
      if (!disposed && state.check === "checking") inspect("error");
    } finally {
      checking = false;
    }
  };
  checkNow = () => { void check(); };
  const autoCheck = () => {
    if (navigator.onLine !== false && Date.now() - checkedAt >= 15 * 60 * 1000) void check();
  };
  const resume = () => { if (document.visibilityState === "visible") autoCheck(); };
  document.addEventListener("visibilitychange", resume);
  window.addEventListener("online", autoCheck);
  window.addEventListener("focus", autoCheck);
  return () => {
    disposed = true;
    watch(null);
    registration.removeEventListener("updatefound", track);
    container.removeEventListener("controllerchange", controlled);
    document.removeEventListener("visibilitychange", resume);
    window.removeEventListener("online", autoCheck);
    window.removeEventListener("focus", autoCheck);
    clearTimeout(timer);
    apply = undefined;
    checkNow = undefined;
  };
}

let started = false;
export function startWebOffline() {
  if (started || !import.meta.env.PROD || isAndroid() || !window.isSecureContext || !("serviceWorker" in navigator)) return;
  started = true;
  const start = () => {
    checkNow = undefined;
    change({ check: "checking" });
    void connectWebOffline(navigator.serviceWorker, new URL(import.meta.env.BASE_URL, location.href), () => location.reload())
      .catch(() => {
        checkNow = start;
        change({ failed: true, check: "error" });
      });
  };
  if (document.readyState === "complete") setTimeout(start, 0);
  else window.addEventListener("load", start, { once: true });
}
