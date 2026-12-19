export const maxOrderQuantity = 10;

export const geminiPro = {
  id: "geminiPro3m",
  title: "Gemini Pro · 3 个月兑换码",
  earlyPriceCents: 4900,
  regularPriceCents: 12000,
  earlyLimit: 100,
} as const;

export type GeminiOffer = {
  unitPriceCents: number;
  available: number;
  sold: number;
  earlyBird: boolean;
  earlyBirdHeld: boolean;
  earlyRemaining: number;
};

export type GeminiSupplierStock = "in_stock" | "out_of_stock" | "unknown";
export type GeminiCatalogOffer = GeminiOffer & { supplierStock: GeminiSupplierStock };

export const tokenPlans = [
  { id: "300", label: "300亿 Token", amountCents: 3990 },
  { id: "10", label: "10亿 Token", amountCents: 150 },
] as const;

export const retiredTokenPlans = [
  { id: "200", label: "200亿 Token", amountCents: 3640 },
  { id: "150", label: "150亿 Token", amountCents: 3150 },
  { id: "100", label: "100亿 Token", amountCents: 2030 },
] as const;
export const accountPriceCents = 1200;
export const gptPlusPriceCents = 9000;
export const codexPhone = {
  id: "codexPhone",
  title: "Codex Verify Phone · Codex 接码",
  priceCents: 590,
} as const;
export const accountTitle = "Muse AI · 成品账号 + 10亿 Token";

export const muse310 = {
  id: "muse310",
  title: "Muse 310 亿 Token【绝版号】· 5 天质保",
  priceCents: 5500,
  guide: "核款后先交付自带 10 亿 Token 的账号。请登录 https://muse.ai/ ，复制该账号的邀请码发给店主，由店主再充值 300 亿，合计 310 亿 Token。请勿发送密码、验证码或取码链接。",
} as const;
