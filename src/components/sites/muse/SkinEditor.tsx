"use client";

import { useEffect, useState } from "react";
import { Check, CircleCheck, Palette, RefreshCw } from "lucide-react";
import { isSiteSkin, type SiteSkin, type SkinSetting } from "@/lib/site-skin";
import { storeApiUrl } from "./store-api";

const skins = [
  { id: "goat", name: "羊年大吉", description: "朱红与鎏金，福羊、灯笼和飘雪" },
  { id: "classic", name: "经典原版", description: "蓝白配色，保留原版标志与动效" },
] as const;

export function SkinEditor({ save }: { save: (setting: SkinSetting) => Promise<SkinSetting> }) {
  const [current, setCurrent] = useState<SkinSetting>();
  const [choice, setChoice] = useState<SiteSkin>();
  const [busy, setBusy] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  function reload() {
    setBusy(true);
    setError("");
    setFeedback("");
    setAttempt(n => n + 1);
  }

  useEffect(() => {
    let active = true;
    async function read() {
      try {
        const response = await fetch(storeApiUrl("/api/skin"), {cache:"no-store", signal:AbortSignal.timeout(8000)});
        const data = response.ok ? await response.json() : null;
        if (!isSiteSkin(data?.skin) || !Number.isSafeInteger(data?.revision)) throw new Error();
        if (!active) return;
        if (data.revision < Number(document.documentElement.dataset.skinRevision || 0)) throw new Error();
        setCurrent(data);
        setChoice(data.skin);
        window.dispatchEvent(new CustomEvent("muse:skin-saved", {detail:data}));
      } catch {
        if (active) setError("无法读取全站皮肤，请重新读取。");
      } finally {
        if (active) setBusy(false);
      }
    }
    void read();
    const sync = (event: Event) => {
      const setting = (event as CustomEvent<SkinSetting>).detail;
      setCurrent(setting);
      setChoice(setting.skin);
      setError("");
      setFeedback("已同步最新皮肤");
    };
    window.addEventListener("muse:skin-changed", sync);
    return () => { active = false; window.removeEventListener("muse:skin-changed", sync); };
  }, [attempt]);

  async function apply() {
    if (!current || !choice || busy || choice === current.skin) return;
    setBusy(true);
    setFeedback("");
    setError("");
    try {
      const setting = await save({skin:choice, revision:current.revision});
      if (setting?.skin !== choice || setting.revision !== current.revision + 1) throw new Error("请重新读取确认生效状态");
      if (setting.revision < Number(document.documentElement.dataset.skinRevision || 0)) return;
      setCurrent(setting);
      window.dispatchEvent(new CustomEvent("muse:skin-saved", {detail:setting}));
      setFeedback("全站已切换为「" + skins.find(item => item.id === choice)?.name + "」");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "请重新读取并确认生效状态。");
    } finally {
      setBusy(false);
    }
  }

  return <section className="skin-editor" aria-labelledby="skin-heading">
    <h2 id="skin-heading"><Palette size={21}/>全站皮肤</h2>
    <p>商店、教程、合伙人页面和各工作台统一换肤。应用后新页面立即生效，已打开的页面会自动同步。</p>
    <div className="skin-choices">
      {skins.map(item => <button key={item.id} type="button" className="skin-choice" data-choice={item.id}
        disabled={!current || busy} aria-pressed={choice === item.id}
        onClick={() => {setChoice(item.id);setFeedback("");}}>
        <span className="skin-sample" aria-hidden="true"><i/><b>{item.id === "goat" ? "羊年大吉" : "卡密大王"}</b></span>
        <span className="skin-name">{item.name}{current?.skin === item.id && <small>使用中</small>}
          {item.id === choice && <CircleCheck size={20}/>}</span>
        <span className="skin-desc">{item.description}</span>
      </button>)}
    </div>
    <div className="skin-actions">
      <button className="wb-primary" type="button" disabled={busy || !current || !!error || choice === current.skin} onClick={apply}>
        <Check size={16}/>{busy ? (current ? "同步中…" : "读取中…") : "应用到全站"}
      </button>
      <button type="button" onClick={reload} disabled={busy}><RefreshCw size={14}/>重新读取</button>
      {error ? <span role="alert" className="wb-error">{error}</span> : <span role="status">{feedback}</span>}
    </div>
  </section>;
}
