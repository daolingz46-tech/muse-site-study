import { useEffect, useRef, useState } from "react";
import {
  buildRollSlots,
  interpolateSales,
  SALES_ROLL_DURATION_MS,
  SALES_UPDATE_DURATION_MS,
} from "@/lib/sales-roll";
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

function Laurel() {
  return <svg className="service-laurel" viewBox="0 0 34 56" fill="currentColor" aria-hidden="true">
    <path d="M31 53C11 46 4 25 17 7" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
    <path d="M14 12Q14 4 24 1Q23 9 14 12ZM11 21Q3 16 7 6Q13 13 11 21ZM11 23Q12 15 22 13Q19 21 11 23ZM11 33Q2 29 1 19Q10 23 11 33ZM12 34Q10 26 19 22Q19 31 12 34ZM17 44Q6 43 3 33Q13 35 17 44ZM18 43Q13 37 21 32Q23 39 18 43ZM29 52Q18 56 11 46Q22 45 29 52ZM28 51Q20 47 26 39Q31 44 28 51Z"/>
  </svg>;
}

export function ServicePreview({total}:{total:number | null}) {
  const [displayed, setDisplayed] = useState<number | null>(null);
  const currentRef = useRef<number | null>(null);
  const startedIntroRef = useRef(false);

  useEffect(() => {
    if (total === null) return;
    const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      startedIntroRef.current = true;
      currentRef.current = total;
      const frame = window.requestAnimationFrame(() => setDisplayed(total));
      return () => window.cancelAnimationFrame(frame);
    }

    let frame = 0;
    let startTime: number | null = null;
    const isIntro = !startedIntroRef.current;
    const from = isIntro ? Math.min(1, total) : (currentRef.current ?? total);
    const duration = isIntro ? SALES_ROLL_DURATION_MS : SALES_UPDATE_DURATION_MS;

    if (from === total) {
      startedIntroRef.current = true;
      currentRef.current = total;
      frame = window.requestAnimationFrame(() => setDisplayed(total));
      return () => window.cancelAnimationFrame(frame);
    }

    const tick = (now: number) => {
      if (startTime === null) startTime = now;
      const progress = Math.min(1, (now - startTime) / duration);
      const next = progress >= 1 ? total : interpolateSales(from, total, progress);
      currentRef.current = next;
      setDisplayed(next);
      if (progress < 1) {
        frame = window.requestAnimationFrame(tick);
      }
    };

    const launch = () => {
      if (document.hidden) return;
      document.removeEventListener("visibilitychange", launch);
      startedIntroRef.current = true;
      currentRef.current = from;
      frame = window.requestAnimationFrame(tick);
    };

    if (document.hidden) {
      document.addEventListener("visibilitychange", launch);
    } else {
      launch();
    }

    return () => {
      document.removeEventListener("visibilitychange", launch);
      window.cancelAnimationFrame(frame);
    };
  }, [total]);

  const label = total === null ? "…" : total.toLocaleString("zh-CN");
  const slots = displayed === null ? null : buildRollSlots(displayed);

  return <div className="service-preview">
    <div className="service-milestone">
      <Laurel />
      <div className="service-count">
        <span>累计销量</span>
        <strong aria-label={label}>
          {slots ? slots.map(slot =>
            slot.kind === "comma" ? (
              <span className="service-count-comma" aria-hidden="true" key={`c-${slot.place}`} style={{ opacity: slot.opacity }}>
                <span className="service-count-glyph">,</span>
              </span>
            ) : (
              <span className="service-count-slot" aria-hidden="true" key={`d-${slot.place}`}>
                <span className="service-count-reel" style={{ transform: `translate3d(0,${-slot.carry * 50}%,0)` }}>
                  <span className="service-count-glyph">{slot.current || "\u00A0"}</span>
                  <span className="service-count-glyph">{slot.next}</span>
                </span>
              </span>
            )
          ) : <span className="service-count-glyph" aria-hidden="true">…</span>}
        </strong>
        <span>笔</span>
      </div>
      <Laurel />
    </div>
  </div>;
}
