import React from "react";
import ReactDOM from "react-dom/client";
import { HashRouter } from "react-router-dom";
import { App } from "./ui/App";
import { services } from "./app/services";
import { installAndroidBackHandler } from "./app/android-back";
import { installPlatformRuntime } from "./app/platform";
import "./ui/styles.css";
import "./ui/feature-layouts.css";
import "./ui/final-design.css";
import "./ui/editorial.css";
import "./ui/motion.css";
import { restoreAppearance } from "./app/appearance";
import { NativeRouteState } from "./app/native-route-state";
import { startWebOffline } from "./app/web-offline";

void installAndroidBackHandler();
const root = document.getElementById("root");
if (!root) throw new Error("App root missing");
// Resolve a native launch URI before the root route can redirect to Home.
async function mount() {
  await restoreAppearance();
  await installPlatformRuntime().catch(() => undefined);
  ReactDOM.createRoot(root!).render(
  <React.StrictMode>
    <HashRouter>
      <NativeRouteState />
      <App services={services} />
    </HashRouter>
  </React.StrictMode>,
);
}
void mount();
startWebOffline();
