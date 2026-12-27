"use client";

import { useLayoutEffect } from "react";
import { Workbench } from "./Workbench";

// Normalize legacy agent bookmarks before the workbench reads the active tab.
export function AgentAdminPage() {
  useLayoutEffect(() => {
    const url = new URL(window.location.href);
    if (!/\/admin\/agents\/?$/.test(url.pathname)) return;
    const selected = url.hash.slice(1) || url.searchParams.get("view") || "";
    const view = ["partner-applications", "agent-rules", "commission-review", "payout-review"].includes(selected) ? selected : "agent-list";
    history.replaceState(null, "", url.pathname.replace(/agents\/?$/, "") + "?view=" + view);
    window.dispatchEvent(new Event("workspace-view"));
  }, []);
  return <Workbench/>;
}
