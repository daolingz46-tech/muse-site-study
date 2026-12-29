import { validDeliveryAddress } from "../../../lib/delivery-address";
import { partnerMemberships } from "../../../lib/products";

export const standardPartner = partnerMemberships[0];
type Profile = { applicant: string; channel: string; intro: string; email: string };

// Both the partner page and the Christmas gift use this email-verified signup.
// Only a verified response can unlock the workbench. No order or payment is needed.
async function freePartnerAccess(profile: Profile, code?: string, gift = false) {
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

// Keep one verification per document. Never copy the code into the draft or
// persist contact details. Switching gifts or closing a dialog only detaches
// its view, including while the original request is still in flight.
type Verification = {
  profile?: Profile;
  gift?: boolean;
  busy?: "send" | "check";
  expiresAt?: number;
  expired?: boolean;
  retryIn?: number;
  error?: string;
  active?: boolean;
};
const initial: Verification = {};
let state = initial;
const listeners = new Set<() => void>();
let timer: number | undefined;

function publish(next: Verification) {
  state = next;
  for (const listener of listeners) listener();
}

// Background tabs throttle timers. Recalculate from the deadline on return.
function syncClock() {
  window.clearTimeout(timer);
  if (!state.expiresAt || state.busy) return;
  const left = state.expiresAt - Date.now();
  if (left <= 0) {
    publish({expired:true,error:listeners.size ? "验证码已过期，请重新获取。" : undefined});
    return;
  }
  const retryIn = Math.max(0, Math.ceil((left - 240_000) / 1000));
  if (state.retryIn !== retryIn) publish({...state, retryIn});
  timer = window.setTimeout(syncClock, retryIn && listeners.size ? Math.min(1000, left) : left);
}

export const freeSignup = {
  snapshot: () => state,
  initial: () => initial,
  subscribe(listener: () => void) {
    listeners.add(listener);
    document.addEventListener("visibilitychange", syncClock);
    window.addEventListener("pageshow", syncClock);
    syncClock();
    return () => {
      listeners.delete(listener);
      if (!listeners.size) {
        document.removeEventListener("visibilitychange", syncClock);
        window.removeEventListener("pageshow", syncClock);
        syncClock();
      }
    };
  },
  changeEmail() {
    if (state.busy || state.active) return;
    window.clearTimeout(timer);
    publish(initial);
  },
  clearError() {
    if (state.error) publish({...state,error:undefined});
  },
  async submit(data: Profile, code?: string, fromGift = false) {
    syncClock();
    const sending = code === undefined;
    if (state.busy || state.active || (sending && state.retryIn)) return false;
    const email = data.email.trim().toLowerCase();
    if (!sending && (!state.expiresAt || email !== state.profile?.email)) return false;
    const previous = state;
    const profile = {applicant:data.applicant,channel:data.channel,intro:data.intro,email};
    const gift = previous.gift ?? fromGift;
    const startedAt = Date.now();
    publish({...previous,profile,gift,busy:sending ? "send" : "check",error:undefined});
    try {
      await freePartnerAccess(profile,code,gift);
      publish(sending ? {profile,gift,expiresAt:startedAt+300_000} : {active:true});
      return !sending;
    } catch (cause) {
      publish({...previous,error:cause instanceof Error ? cause.message : "开通失败，请稍后重试。"});
      return false;
    } finally {
      syncClock();
    }
  },
};
