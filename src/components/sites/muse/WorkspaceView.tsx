"use client";

import { Activity, useLayoutEffect, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import "./workspace-view.css";

const changed = "workspace-view";
function subscribe(update: () => void) {
  window.addEventListener("popstate", update);
  window.addEventListener("hashchange", update);
  window.addEventListener(changed, update);
  return () => {
    window.removeEventListener("popstate", update);
    window.removeEventListener("hashchange", update);
    window.removeEventListener(changed, update);
  };
}

function readView() {
  const { search, hash } = window.location;
  if (/^#(order|status)=/.test(hash)) return "orders";
  return hash.slice(1) || new URLSearchParams(search).get("view") || "";
}

export function useWorkspaceView<T extends string>(pages: readonly T[]) {
  const selected = useSyncExternalStore(subscribe, readView, () => "");
  const view = pages.find(page => page === selected) ?? pages[0];
  useLayoutEffect(() => {
    // Normalize old bookmarks before the browser can jump to a section.
    if (location.hash.slice(1) === view) history.replaceState(null, "", "?view=" + view);
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [view]);

  function navigate(next: T) {
    if (next !== view) {
      history.pushState(null, "", "?view=" + next);
      window.dispatchEvent(new Event(changed));
    } else window.scrollTo({ top: 0, behavior: "instant" });
  }

  function link(next: T) {
    return {
      href: "?view=" + next,
      "aria-current": next === view ? "page" as const : undefined,
      onClick(event: MouseEvent<HTMLAnchorElement>) {
        if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        navigate(next);
      },
    };
  }
  return { view, link, navigate };
}

// Mount on first visit. Keep form drafts when leaving, but pause page effects.
export function WorkspaceView({ active, children }: { active: boolean; children: ReactNode }) {
  const [visited, setVisited] = useState(active);
  if (active && !visited) setVisited(true);
  if (!active && !visited) return null;
  return <Activity mode={active ? "visible" : "hidden"}>
    <div className="workspace-view">{children}</div>
  </Activity>;
}
