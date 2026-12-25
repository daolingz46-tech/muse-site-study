"use client";

import { ArrowUp, WifiOff, X } from "lucide-react";
import { Activity, useEffect, useEffectEvent, useLayoutEffect, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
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

export function WorkspaceTools() {
  const [deep,setDeep]=useState(false);
  const [offline,setOffline]=useState(false);
  useEffect(()=>{
    const scroll=()=>setDeep(window.scrollY>Math.max(520,window.innerHeight*.85));
    const network=()=>setOffline(!navigator.onLine);
    scroll();
    network();
    window.addEventListener("scroll",scroll,{passive:true});
    window.addEventListener("offline",network);
    window.addEventListener("online",network);
    return ()=>{
      window.removeEventListener("scroll",scroll);
      window.removeEventListener("offline",network);
      window.removeEventListener("online",network);
    };
  },[]);
  return <>
    {offline && <div role="alert" className="desk-offline"><WifiOff size={16}/>网络已断开，请先核对操作结果再重试</div>}
    {deep && <button type="button" className="desk-top" aria-label="回到顶部" title="回到顶部"
      onClick={()=>window.scrollTo({top:0,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"})}>
      <ArrowUp size={19}/>
    </button>}
  </>;
}

// Keep feedback visible even when the triggering row is several screens down.
export function DeskFeedback({error,message,close}:{error?:string;message?:string;close:()=>void}) {
  const dismiss=useEffectEvent(close);
  useEffect(()=>{
    if(error || !message) return;
    const timer=setTimeout(()=>dismiss(),4800);
    return ()=>clearTimeout(timer);
  },[error,message]);
  if(!error && !message) return null;
  return <div className="desk-feedback" data-error={!!error} role={error?"alert":"status"}>
    <span>{error || message}</span>
    <button type="button" aria-label="关闭反馈" onClick={close}><X size={17}/></button>
  </div>;
}
