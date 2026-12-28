export const maxOrderQuantity = 10;

export const geminiPro = {
  id: "geminiPro3m",
  title: "Gemini Pro · 3 个月兑换码",
  earlyPriceCents: 4900,
  regularPriceCents: 12000,
  earlyLimit: 100,
} as const;

export function geminiPaymentKey(unitPriceCents: number) {
  if (unitPriceCents === geminiPro.earlyPriceCents) return "geminiPro3mEarly";
  if (unitPriceCents === geminiPro.regularPriceCents) return "geminiPro3mRegular";
  return null;
}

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

export const token30 = { id: "30", label: "30亿 Token", amountCents: 450 } as const;
export const token30Key = "token:" + token30.label;
export const token30Title = "Muse Token · " + token30.label;

export const partnerMemberships = [
  { id: "partner-basic", title: "合伙人 · 标准版", priceCents: 0, shareBps: 2000, label: "标准合伙人", details: ["限时免费 · 永久有效", "利润分成 20%"] },
  { id: "partner-pro", title: "合伙人 · 高级版", priceCents: 1990, shareBps: 4000, label: "高级合伙人", details: ["永久有效", "利润分成 40%"] },
  { id: "partner-max", title: "合伙人 · 高级旗舰", priceCents: 4990, shareBps: 6500, label: "高级旗舰", details: ["永久有效", "利润分成 65%"] },
  { id: "api-basic", title: "API 合伙人 · 标准版", priceCents: 2600, shareBps: 4500, label: "标准 API 合伙人", details: ["永久有效", "毛利分成 45%"] },
  { id: "api-pro", title: "API 合伙人 · 高级版", priceCents: 7800, shareBps: 6500, label: "高级 API 合伙人", details: ["永久有效", "毛利分成 65%"] },
  { id: "api-max", title: "API 合伙人 · 旗舰版", priceCents: 12900, shareBps: 8500, label: "旗舰 API 合伙人", details: ["永久有效", "毛利分成 85%"] },
] as const;

export const partnerUpgradePlans = [
  { id: "upgrade-basic-pro", title: "合伙人升级 · 标准→高级", priceCents: 1990, fromTier: "partner-basic", toTier: "partner-pro", shareBps: 4000, label: "标准升高级" },
  { id: "upgrade-basic-max", title: "合伙人升级 · 标准→旗舰", priceCents: 4990, fromTier: "partner-basic", toTier: "partner-max", shareBps: 6500, label: "标准升旗舰" },
  { id: "upgrade-pro-max", title: "合伙人升级 · 高级→旗舰", priceCents: 3000, fromTier: "partner-pro", toTier: "partner-max", shareBps: 6500, label: "高级升旗舰" },
] as const;

export const tokenPlans = [
  { id: "300", label: "300亿 Token", amountCents: 3990 },
  token30,
  { id: "10", label: "10亿 Token", amountCents: 150 },
] as const;

export const retiredTokenPlans = [
  { id: "200", label: "200亿 Token", amountCents: 3640 },
  { id: "150", label: "150亿 Token", amountCents: 3150 },
  { id: "100", label: "100亿 Token", amountCents: 2030 },
] as const;
export const accountPriceCents = 800;
export const gptPlusPriceCents = 9000;
export const christmasGift = {
  planId: "vietnamPlus30",
  priceCents: 6900,
  limit: 10,
  soldOut: "10 份圣诞礼物已领完",
} as const;
export const christmasPartnerGift = {
  planId: partnerMemberships[0].id,
  priceCents: partnerMemberships[0].priceCents,
  limit: 10,
  // Retained only to identify receipts issued before free signup.
  paymentKey: "partner-basic-gift",
  legacyPriceCents: 490,
} as const;
export const gmailAccount = {
  id: "gmailAccount",
  title: "全新 Gmail 账号 · 100% 支持移动端登录",
  priceCents: 1580,
  details: ["全新谷歌邮箱账号", "支持手机 Gmail App 登录 · 登录质保", "电脑端可尝试使用，兼容性不保证", "质保仅限手机端登录"] as const,
  terms: [
    { title: "商品内容", body: "全新 Gmail 邮箱账号，100% 支持移动端登录。请使用手机 Gmail App 添加账号并检查收件。" },
    { title: "电脑端使用", body: "可尝试在 PC 或桌面端使用，具体兼容性以账号实际使用情况为准，电脑端登录不在质保范围内。" },
    { title: "登录质保", body: "质保仅限手机端 Gmail App 登录。收到商品后请尽快完成首次登录检查，如有手机端登录问题，请凭订单号联系售后。" },
  ],
} as const;
export const codexPhone = {
  id: "codexPhone",
  title: "Codex Verify Phone · Codex 接码",
  priceCents: 590,
} as const;
export const accountTitle = "Muse AI · 新号 + 10亿 Token";

export const newInviteLimit = "最多邀请 3 人，最高 30 亿 Token";
export const oldInviteLimit = "最多邀请 30 人，最高 300 亿 Token";
export const newAccountDetails = [newInviteLimit, "7 天封号质保 · 封号免费换号", "请在 8 小时内首次登录验证"] as const;

export const museOld = {
  details: [oldInviteLimit, "已过风控期 · 零封号记录 · 封号可补", "充值卡需另购"],
  id: "museOld",
  title: "Muse AI · 超稳老号 + 10亿 Token",
  priceCents: 1200,
  guide: "请在 https://muse.ai/ 登录，使用随账号提供的接码网址获取验证码。账号自带 10 亿 Token，充值卡需另购。封号可补，请保留订单号联系售后。",
} as const;

export const muse310 = {
  id: "muse310",
  title: "Muse 310 亿 Token 成品号【绝版号】· 无封号记录超稳老号",
  priceCents: 5500,
  guide: "每份包含自带 10 亿 Token 的绝版账号和一张可用 30 次的充值 CDK。请登录 https://muse.ai/ ，打开邮件中对应的兑换链接，按页面提示为该账号充值。全部兑换后增加 300 亿，合计 310 亿 Token。请妥善保管账号、取码链接和 CDK。",
} as const;
