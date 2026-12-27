import type { Metadata } from "next";

export const siteUrl = "https://musetoken.store";
export const productPaths = { muse: "/account/", "muse-token": "/token/", gpt: "/gpt/", mail: "/mail/", gmail: "/gmail/", gemini: "/gemini/", claude: "/claude/" } as const;
export const publicPages = {
  "/": { title: "卡密大王 Muse｜Muse AI 账号与 Muse Token 充值", description: "卡密大王提供 Muse AI 成品账号和 Muse Token 充值。查看商品说明、购买须知、邮箱交付流程及充值教程，按需选择账号或为已有账号补充 Token。" },
  "/partner/": { title: "合伙人计划｜推广分成与 API 接入 · 卡密大王", description: "卡密大王合伙人计划。了解推广合伙人的永久分成、API 合伙人预约与接入方式、三档权益和升级规则。" },
  "/account/": { title: "Muse AI 账号｜成品账号与购买须知 · 卡密大王", description: "了解 Muse AI 成品账号及所含 10 亿 Token，比较当前账号方案，查看收件邮箱填写、交付后首次登录检查及售后说明。" },
  "/token/": { title: "Muse Token 充值｜额度选择与充值说明 · 卡密大王", description: "为已有 Muse 账号补充 Token。查看充值额度与当前价格，核对账号邀请码，了解付款核实、充值进度查询及售后流程；本商品不包含账号。" },
  "/gpt/": { title: "GPT 账号与 Plus 代充｜方案说明 · 卡密大王", description: "查看 GPT 账号、资格账号与 Plus 代充方案。购买前核对订阅是否包含、账号资格、首次登录时限和各方案的交付及质保要求。" },
  "/claude/": { title: "Claude KYC 门户验证与 Pro 代充 · 卡密大王", description: "Claude KYC 验证入口链接通过邮箱交付，另提供 Claude Pro 1 个月代充服务。请核对服务范围与收件邮箱。" },
  "/mail/": { title: "Mail.com 邮箱账号｜购买与交付说明 · 卡密大王", description: "Mail.com 邮箱账号交付邮箱与密码，核实收款后通过邮件发送。查看当前售价、使用与交付说明，库存不足时交付可能延迟，可联系售后查询进度。" },
  "/gmail/": { title: "全新 Gmail 邮箱账号｜手机端登录质保 · 卡密大王", description: "全新 Gmail 邮箱账号，支持手机端 Gmail App 登录，通过邮件交付。电脑端可尝试使用，兼容性不保证，登录质保仅限手机端。" },
  "/gemini/": { title: "Gemini Pro 3 个月兑换码｜无需绑卡 · 卡密大王", description: "Gemini Pro 3 个月兑换码，符合条件的账号可使用反重力（Antigravity）。核实收款后邮件交付。下单前请确认账号条件、兑换排队及 24 小时售后。" },
  "/guides/order-help/": { title: "如何查询订单、核对付款和找回交付邮件 · 卡密大王", description: "卡密大王订单帮助。说明本机四位订单码、跨设备邮箱验证、付款状态、重复付款预防以及未收到交付邮件时的处理步骤。" },
  "/guides/partners/": { title: "推广合伙人与 API 合伙人有什么区别 · 卡密大王", description: "比较卡密大王推广合伙人和 API 合伙人的适用场景、三档分成比例、开通和升级方式，了解预约与接入的区别。" },
  "/guides/muse-account/": { title: "Muse AI 账号购买与首次登录教程 · 卡密大王", description: "从选择 Muse AI 账号、填写收件邮箱到查询交付和首次登录检查，逐步了解购买流程、账号信息保管及售后所需资料。" },
  "/guides/muse-token/": { title: "Muse Token 充值教程｜邀请码与到账查询 · 卡密大王", description: "了解 Muse Token 充值前的账号准备、额度选择、邀请码核对、付款核实及充值进度查询，避免把账号商品与 Token 充值混淆。" },
} as const;

export function pageMetadata(path: keyof typeof publicPages): Metadata {
  const page = publicPages[path];
  const canonical=siteUrl+path;
  const image=siteUrl+"/sites/muse/store-logo.png";
  return {
    ...page, alternates:{canonical}, robots:{index:true,follow:true},
    openGraph:{...page,url:canonical,siteName:"卡密大王",locale:"zh_CN",type:"website",images:[{url:image,alt:"卡密大王"}]},
    twitter:{card:"summary",...page,images:[image]},
  };
}
