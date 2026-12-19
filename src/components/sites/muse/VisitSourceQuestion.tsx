"use client";

import { Gift, ChevronDown } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { reportedSources, type ReportedSource } from "../../../lib/traffic";
import { reportVisitSource } from "./traffic-client";

const storageKey = "muse-visit-source-answered";
let answeredInPage = false;

function hasAnswered() {
  try {
    return answeredInPage || localStorage.getItem(storageKey) === "1";
  } catch {
    return answeredInPage;
  }
}

function subscribeToVisibility(check: () => void) {
  window.addEventListener("storage", check);
  window.addEventListener("pageshow", check);
  window.addEventListener(storageKey, check);
  return () => {
    window.removeEventListener("storage", check);
    window.removeEventListener("pageshow", check);
    window.removeEventListener(storageKey, check);
  };
}

function shouldShowQuestion() {
  return (location.hostname === "musetoken.store" || process.env.NEXT_PUBLIC_CATALOG_PREVIEW === "1") && !hasAnswered();
}

function rememberAnswer() {
  answeredInPage = true;
  try { localStorage.setItem(storageKey, "1"); } catch { /* Storage can be disabled. */ }
  window.dispatchEvent(new Event(storageKey));
}

export function VisitSourceQuestion() {
  const visible = useSyncExternalStore(subscribeToVisibility, shouldShowQuestion, () => false);
  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function answer(source: ReportedSource) {
    if (hasAnswered() || saving) return;
    if (process.env.NEXT_PUBLIC_CATALOG_PREVIEW === "1") { rememberAnswer(); return; }
    setSaving(true);
    setError("");
    try {
      await reportVisitSource(source);
      rememberAnswer();
    } catch {
      setError("没能保存你的选择，点一下可以重试。");
    } finally {
      setSaving(false);
    }
  }

  if (!visible) return null;
  return (
    <section className="muse-visit-source" aria-label="首次访问来源">
      <button className="muse-reward-toggle" type="button" aria-expanded={expanded}
        aria-controls="muse-source-options" onClick={() => setExpanded(value => !value)}>
        <Gift className="muse-reward-icon" size={23} aria-hidden="true"/>
        <span className="muse-reward-copy">
          <strong>赠送 10 亿 Muse Token</strong>
          <span>下单并完成问卷后即可获赠</span>
        </span>
        <span className="muse-reward-action">{expanded ? "收起" : "立即领取"}<ChevronDown size={14} aria-hidden="true"/></span>
      </button>
      <div id="muse-source-options" hidden={!expanded}>
        <h2>你是从哪里知道卡密大王的？</h2>
        <div className="muse-visit-source-options">
          {reportedSources.map(([source, label]) => (
            <button key={source} type="button" disabled={saving} onClick={() => void answer(source)}>{label}</button>
          ))}
        </div>
        {error && <p role="status">{error}</p>}
      </div>
    </section>
  );
}
