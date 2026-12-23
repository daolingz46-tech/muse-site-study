// Shared by the Next storefront/workbenches and the standalone partner page.
(() => {
  const root = document.documentElement;
  const api = document.currentScript.dataset.api || "/api/skin";
  let pending = false;

  function apply(setting) {
    if (!setting || !["goat", "classic"].includes(setting.skin) ||
        !Number.isSafeInteger(setting.revision) || setting.revision <= Number(root.dataset.skinRevision || 0)) return;
    root.dataset.skin = setting.skin;
    root.dataset.skinRevision = String(setting.revision);
    window.dispatchEvent(new CustomEvent("muse:skin-changed", { detail: setting }));
  }

  async function refresh() {
    if (pending || document.hidden) return;
    pending = true;
    try {
      const response = await fetch(api, { cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (response.ok) apply(await response.json());
    } catch { /* Keep the last rendered skin when offline. */ }
    finally { pending = false; }
  }

  window.addEventListener("muse:skin-saved", event => {
    apply(event.detail);
    try { localStorage.setItem("muse-skin-revision", String(event.detail.revision)); } catch { /* Polling still works. */ }
  });
  window.addEventListener("storage", event => {
    if (event.key === "muse-skin-revision") void refresh();
  });
  window.addEventListener("pageshow", event => { if (event.persisted) void refresh(); });
  document.addEventListener("visibilitychange", refresh);
  if (!root.dataset.skin) void refresh();
  window.setInterval(refresh, 30000);
})();
