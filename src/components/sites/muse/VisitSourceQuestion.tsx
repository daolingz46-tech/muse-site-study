"use client";

import { MessageCircle, ChevronDown } from "lucide-react";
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
  return location.hostname === "musetoken.store" && !hasAnswered();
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
        <MessageCircle className="muse-reward-icon" size={23} aria-hidden="true"/>
        <span className="muse-reward-copy">
          <strong>你是从哪里知道卡密大王的？</strong>
          <span>选填，不影响下单</span>
        </span>
        <span className="muse-reward-action">{expanded ? "收起" : "选择来源"}<ChevronDown size={14} aria-hidden="true"/></span>
      </button>
      <div id="muse-source-options" hidden={!expanded}>
        <h2>请选择一个渠道</h2>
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
