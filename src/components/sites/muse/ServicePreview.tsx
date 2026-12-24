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

export function ServicePreview({total}:{total:string}) {
  return <div className="service-preview">
    <div className="service-milestone">
      <Laurel />
      <div className="service-count">
        <span>累计下单</span>
        <strong>{total}</strong>
        <span>笔</span>
      </div>
      <Laurel />
    </div>
    <small>以 522 为起点，含未付款订单</small>
  </div>;
}
