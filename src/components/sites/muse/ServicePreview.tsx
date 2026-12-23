import { useEffect, useState } from "react";

import "./service-preview.css";

export const servicePreview = process.env.NEXT_PUBLIC_SERVICE_PREVIEW === "true";

const brands = {
  muse: ["Muse AI", "陪你工作与生活的个人 AI 助手"],
  gpt: ["ChatGPT", "从灵感到成稿的全能 AI 助手"],
  codex: ["Codex", "能写代码、跑测试、修复问题的编程 Agent"],
  gemini: ["Gemini", "能读图、看视频、分析长文的多模态 AI"],
  claude: ["Claude", "擅长复杂工程的顶级代码 Agent"],
  mail: ["Mail.com", "自由选择邮箱后缀的个性化邮箱"],
  gmail: ["Gmail", "连接 Google 办公应用的智能邮箱"],
} as const;

export function BrandPosition({brand}:{brand:keyof typeof brands}) {
  const [name,description] = brands[brand];
  return <div className="brand-position" key={brand}>
    <strong>{name}</strong>
    <span>{description}</span>
  </div>;
}

export function ServicePreview() {
  const [base,setBase] = useState<number>();
  const [extra,setExtra] = useState(0);
  useEffect(() => {
    let active = true;
    let timer = 0;
    let simulated = 0;
    try { simulated = Number(sessionStorage.getItem("service-demo")) || 0; } catch {}
    function animate() {
      const seconds = 2 + Math.round(4 * (Math.random() + Math.random()));
      timer = window.setTimeout(() => {
        if (!document.hidden) {
          simulated++;
          setExtra(simulated);
          try { sessionStorage.setItem("service-demo",String(simulated)); } catch {}
        }
        animate();
      }, seconds * 1000);
    }
    async function refresh() {
      if (document.hidden) return;
      try {
        const response = await fetch("/api/service-estimate",{cache:"no-store",signal:AbortSignal.timeout(8000)});
        if (!response.ok) return;
        const {estimate} = await response.json();
        if (active && Number.isSafeInteger(estimate) && estimate >= 0) {
          setExtra(simulated);
          setBase(estimate);
        }
      } catch { /* Retry at the next refresh. */ }
    }
    animate();
    void refresh();
    const interval = window.setInterval(refresh,15000);
    document.addEventListener("visibilitychange",refresh);
    return () => {
      active=false;
      window.clearInterval(interval);
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange",refresh);
    };
  },[]);
  const value = base == null ? "…" : (base + extra).toLocaleString("zh-CN");
  return <div className="service-preview">
    <div className="service-count">
      <span>已服务约</span>
      <strong aria-label={value}>
        {Array.from(value, (digit, i) => (
          <span aria-hidden="true" key={digit + "-" + (value.length - i)}>{digit}</span>
        ))}
      </strong>
      <span>人次</span>
    </div>
    <small>按每 8 元折算 1 人次 · 含模拟增长</small>
  </div>;
}
