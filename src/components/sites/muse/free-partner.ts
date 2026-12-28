import { validDeliveryAddress } from "../../../lib/delivery-address";
import { partnerMemberships } from "../../../lib/products";

export const standardPartner = partnerMemberships[0];
export const resendSeconds = 60;
type Profile = { applicant: string; channel: string; intro: string; email: string };

// Both the partner page and the Christmas gift use this email-verified signup.
// Only a verified response can unlock the workbench. No order or payment is needed.
export async function freePartnerAccess(profile: Profile, code?: string, gift = false) {
  if (standardPartner.id !== "partner-basic" || standardPartner.priceCents !== 0)
    throw new Error("免费开通暂不可用，请刷新页面。");
  if (!validDeliveryAddress(profile.email.trim())) throw new Error("请填写有效的联系邮箱。");
  const result = await fetch("/api/agent/access", {
    method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
    body: JSON.stringify({
      action: "free-partner", planId: standardPartner.id, send: code === undefined,
      applicant: profile.applicant.trim(), channel: profile.channel, intro: profile.intro.trim(),
      email: profile.email.trim().toLowerCase(), code, ...(gift ? { source: "christmas" } : {}),
    }),
    signal: AbortSignal.timeout(20000),
  }).catch(() => { throw new Error(code ? "网络超时，请先登录工作台确认是否已开通。" : "发送超时，请查看邮箱或稍后重试。"); });
  const data = await result.json().catch(() => null);
  if (!result.ok || data?.ok !== true) {
    const message = typeof data?.message === "string" && data.message
      ? data.message : "暂时无法确认，请稍后重试。";
    throw Object.assign(new Error(message), { status: result.status });
  }
}
