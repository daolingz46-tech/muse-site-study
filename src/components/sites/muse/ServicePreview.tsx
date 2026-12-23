import { useEffect, useState } from "react";
import { UsersRound } from "lucide-react";
import "./service-preview.css";

export const servicePreview = process.env.NEXT_PUBLIC_SERVICE_PREVIEW === "true";

const sayings: Record<string,string> = {
  museWarranty: "新毛笔蘸了墨——头一回就有料",
  museOld: "老裁缝穿针——轻车熟路",
  muse310: "老茶壶续满水——越聊越有味",
  "token-10": "小勺舀汤——先尝个鲜",
  "token-100": "给钢笔灌满墨——下笔有底气",
  "token-150": "茶馆里添把椅子——还有得聊",
  "token-200": "说书人带了两壶茶——下回接着讲",
  "token-300": "给话匣子接上电——这一开可收不住",
  vietnamPlus30: "秀才揣了本词典——开口就有词",
  philippinesTopup: "老笔换新芯——接着写，还是那个味",
  pro: "给算盘装马达——越算越来劲",
  codexPhone: "邮差敲门——等的就是这一声",
  geminiPro3m: "风筝遇上顺风——灵感也上天",
  kyc: "门神翻花名册——对上号才开门",
  claudePro: "长卷配上细毛笔——长话也能细说",
  mailCom: "百家姓里挑门牌——各有各的名号",
  gmailAccount: "信鸽认准了家门——来信有着落",
};

export function OfferSaying({codes,selected}:{codes: string[];selected:string}) {
  const [index,setIndex] = useState(0);
  const count = codes.length;
  const active = codes.includes(selected) ? selected : "";
  useEffect(() => {
    if (count < 2 || active || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setIndex(i => (i + 1) % count), 6000);
    return () => window.clearInterval(timer);
  },[count,active]);
  const code = active || codes[index % count];
  const saying = sayings[code];
  if (!saying) return null;
  const [start,end] = saying.split("——");
  return <p className="offer-saying" key={code}>{start}<span>——</span><strong>{end}</strong></p>;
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
  return <div className="service-preview" title="已核款营业额每 8 元折算 1 人次，另含模拟增长">
    <UsersRound size={18} aria-hidden="true"/>
    <span>预估服务</span>
    <strong key={value}>{value}</strong>
    <span>人次</span>
    <small>含模拟增长</small>
  </div>;
}
