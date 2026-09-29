import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { goToDeviceHome } from "./lib/deviceHome";
import { watchOtherTabs } from "./lib/crossTab";
import "./styles/tailwind.css";

// Before React: an installed app launches at the manifest's start_url
// with no hash, and that is where a para's link would otherwise be lost.
goToDeviceHome();

// Also before React: a second tab left open on another page used to
// overwrite this one's work the moment anything made it write.
watchOtherTabs();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

// Offline app shell (PWA). Production only — the dev server would fight
// with a service worker caching its modules.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  // A new worker takes over immediately (it calls skipWaiting), but the
  // page it took over is still running the old bundle — so reload once
  // when that happens, or a stale app can persist across refreshes.
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  });
  window.addEventListener("load", () => {
    navigator.serviceWorker
      // Never let the browser's HTTP cache answer for sw.js itself.
      .register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: "none" })
      .then((reg) => reg.update())
      .catch(() => {});
  });
}
