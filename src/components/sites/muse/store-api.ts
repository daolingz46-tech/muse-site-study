import {checkoutTraffic} from "./traffic-client";
import {christmasGift, christmasPartnerGift, token30Title} from "@/lib/products";
import type { StoreOrder } from "./OrderFlow";

import {storeApiBase,storeApiUrl} from "./store-url";
export {storeApiUrl};

export type CreateStoreOrder = {
  product: "muse" | "muse-token" | "gpt";
  planId?: string;
  expectedUnitPriceCents?: number;
  christmasGift?: boolean;
  email?: string;
  inviteCode?: string;
  method: "alipay" | "wechat";
  acceptedTerms: true;
  eligibleConfirmed?: boolean;
  referralCode?: string;
  verifyReferral?: boolean;
  quantity?: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export type VibePayProductEntry = {
  configured?: boolean;
  enabled: boolean;
  outProductId: string;
  productKey: string;
  billingMode: string | null;
  priceCents: number | null;
  effectiveUnitPriceCents: number | null;
};

export type VibePayProductStatus = VibePayProductEntry & {
  configured: boolean;
  products: Record<string, VibePayProductEntry>;
};

function isSafeVibePayUrl(value: unknown): value is string {
  return typeof value === "string" && value.length <= 2048 && /^(?:https:\/\/|alipays:\/\/)/.test(value);
}

function readOrder(value: unknown): StoreOrder {
  if (!isRecord(value) || typeof value.id !== "string" || typeof value.token !== "string"
    || !value.id || !value.token || typeof value.code !== "string" || !/^\d{4}$/.test(value.code)
    || typeof value.title !== "string" || (value.quantity !== undefined && (!Number.isSafeInteger(value.quantity) || Number(value.quantity) < 1)) || !Number.isSafeInteger(value.amountCents) || Number(value.amountCents) <= 0
    || !Number.isSafeInteger(value.feeCents) || Number(value.feeCents) < 0
    || typeof value.expiresAt !== "number" || !Number.isFinite(value.expiresAt)
    || !["pending", "reported", "processing", "complete", "expired", "cancelled"].includes(String(value.status))
    || !["alipay", "wechat"].includes(String(value.method))
    || (value.product !== "muse" && value.product !== "muse-token" && value.product !== "gpt" && value.product !== "partner")
    || (value.product === "muse-token" && value.title !== token30Title
      ? typeof value.inviteCode !== "string" : typeof value.email !== "string")) {
    throw new Error("订单服务返回异常，请联系支持查询，勿重复付款。");
  }
  if (value.qrImageUrl !== undefined && (typeof value.qrImageUrl !== "string"
    || !value.qrImageUrl.startsWith("/api/") || value.qrImageUrl.includes("\\"))) {
    throw new Error("付款码地址异常，请联系支持。");
  }
  if (value.vibePay !== undefined && (!isRecord(value.vibePay)
    || typeof value.vibePay.outProductId !== "string"
    || typeof value.vibePay.decision !== "string"
    || (value.vibePay.purchaseUrl !== undefined && !isSafeVibePayUrl(value.vibePay.purchaseUrl))
    || (value.vibePay.purchaseQrCode !== undefined && (typeof value.vibePay.purchaseQrCode !== "string" || value.vibePay.purchaseQrCode.length > 2048))
    || typeof value.vibePay.checkedAt !== "number" || !Number.isFinite(value.vibePay.checkedAt)
    || (value.vibePay.confirmedAt !== undefined && value.vibePay.confirmedAt !== null && (typeof value.vibePay.confirmedAt !== "number" || !Number.isFinite(value.vibePay.confirmedAt))))) {
    throw new Error("支付宝收款信息返回异常，请联系支持。");
  }
  if (value.delivery !== undefined && (!isRecord(value.delivery)
    || (value.delivery.method === "email"
      ? typeof value.delivery.sentAt !== "number"
      : value.delivery.method === "manual" ? typeof value.delivery.confirmedAt !== "number"
      : typeof value.delivery.email !== "string" || typeof value.delivery.password !== "string"
        || typeof value.delivery.codeUrl !== "string"))) {
    throw new Error("交付资料返回异常，请联系支持。");
  }
  if (value.deliveryText !== undefined && (value.status !== "complete" || typeof value.deliveryText !== "string")) {
    throw new Error("交付资料返回异常，请联系支持。");
  }
  const order = value as StoreOrder;
  if (order.partnerGift || order.christmasGift) {
    const partner = order.partnerGift === true;
    if (!/^M[a-f0-9]{32}$/.test(order.id) || !/^[a-f0-9]{64}$/.test(order.token)
      || order.quantity !== 1 || order.amountCents !== (partner ? christmasPartnerGift.legacyPriceCents : christmasGift.priceCents) || order.feeCents !== 0
      || (partner
        ? order.product !== "partner" || order.planId !== christmasPartnerGift.planId || order.method !== "alipay"
          || order.christmasGift || !order.vibePay
        : order.product !== "gpt" || order.christmasGift !== true || order.vibePay
          || (order.status === "pending" && order.qrImageUrl !== "/api/payment-qr/" + order.method))) {
      throw new Error("礼物订单信息不符，请先查单，切勿重复付款。");
    }
  }
  return order.qrImageUrl && storeApiBase ? { ...order, qrImageUrl: storeApiUrl(order.qrImageUrl) } : order;
}

async function requestOrder(path: string, payload: unknown): Promise<StoreOrder> {
  let response: Response;
  try {
    response = await fetch(storeApiUrl(path), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload), cache: "no-store", signal: AbortSignal.timeout(25000),
    });
  } catch {
    throw new Error("暂时无法连接订单服务，请稍后重试或联系支持。");
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(isRecord(data) && typeof data.message === "string" ? data.message : "订单操作失败，请联系支持。");
  }
  return readOrder(data);
}

export async function createStoreOrder(input: CreateStoreOrder, requestId: string) {
  return requestOrder("/api/orders", { ...input, requestId, ...checkoutTraffic(), paymentMode: "exact-cents" });
}

// Share only simultaneous reads of the same receipt. Never cache completed
// responses or coalesce a manual payment check with a background lookup.
const inflightLookups = new Map<string, Promise<StoreOrder>>();
export function lookupStoreOrder(id: string, token: string, forceVerify = false) {
  const key=JSON.stringify([id,token,forceVerify]);
  const pending=inflightLookups.get(key);
  if(pending) return pending;
  const result=requestOrder("/api/orders/lookup", forceVerify ? { id, token, forceVerify: true } : { id, token })
    .then(order=>{
      if (order.id !== id || order.token !== token) throw new Error("订单信息不匹配，请联系支持。");
      return order;
    }).finally(()=>inflightLookups.delete(key));
  inflightLookups.set(key,result);
  return result;
}

export async function fetchVibePayProductStatus(): Promise<VibePayProductStatus | null> {
  try {
    const response = await fetch(storeApiUrl("/api/vibe-pay/product?scope=store"), {
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return null;
    const data: unknown = await response.json().catch(() => null);
    if (!isRecord(data) || typeof data.configured !== "boolean" || typeof data.enabled !== "boolean"
      || typeof data.outProductId !== "string" || typeof data.productKey !== "string") {
      return null;
    }
    const products: Record<string, VibePayProductEntry> = {};
    if (isRecord(data.products)) {
      for (const [key, item] of Object.entries(data.products)) {
        if (isRecord(item) && typeof item.enabled === "boolean" && typeof item.outProductId === "string" && typeof item.productKey === "string") {
          products[key] = {
            configured: typeof item.configured === "boolean" ? item.configured : data.configured,
            enabled: item.enabled,
            outProductId: item.outProductId,
            productKey: item.productKey,
            billingMode: typeof item.billingMode === "string" ? item.billingMode : null,
            priceCents: typeof item.priceCents === "number" ? item.priceCents : null,
            effectiveUnitPriceCents: typeof item.effectiveUnitPriceCents === "number" ? item.effectiveUnitPriceCents : null,
          };
        }
      }
    }
    if (!Object.keys(products).length && data.productKey) {
      products[data.productKey] = {
        configured: data.configured,
        enabled: data.enabled,
        outProductId: data.outProductId,
        productKey: data.productKey,
        billingMode: typeof data.billingMode === "string" ? data.billingMode : null,
        priceCents: typeof data.priceCents === "number" ? data.priceCents : null,
        effectiveUnitPriceCents: typeof data.effectiveUnitPriceCents === "number" ? data.effectiveUnitPriceCents : null,
      };
    }
    return {
      configured: data.configured,
      enabled: data.enabled,
      outProductId: data.outProductId,
      productKey: data.productKey,
      billingMode: typeof data.billingMode === "string" ? data.billingMode : null,
      priceCents: typeof data.priceCents === "number" ? data.priceCents : null,
      effectiveUnitPriceCents: typeof data.effectiveUnitPriceCents === "number" ? data.effectiveUnitPriceCents : null,
      products,
    };
  } catch {
    return null;
  }
}

export function reportStorePayment(id: string, token: string, requestReview = false) {
  return requestOrder("/api/orders/report", { id, token, requestReview });
}

export type OrderSummary = { support?:StoreOrder["support"]; kind: "summary"; code: string; title: string; amountCents: number; status: StoreOrder["status"] };
export async function findStoreOrder(identifier: string): Promise<OrderSummary> {
  const response = await fetch(storeApiUrl("/api/orders/find"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ identifier }), cache: "no-store", signal: AbortSignal.timeout(15000) });
  const value: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error(isRecord(value) && typeof value.message === "string" ? value.message : "查询失败，请稍后重试");
  if (!isRecord(value)) throw new Error("订单查询返回异常");
  if (value.kind !== "summary" || typeof value.code !== "string" || !/^\d{4}$/.test(value.code) || (identifier.length === 4 && value.code !== identifier) || typeof value.title !== "string" || !Number.isSafeInteger(value.amountCents) || !["pending", "reported", "processing", "complete", "expired", "cancelled"].includes(String(value.status))) throw new Error("订单查询返回异常");
  return value as OrderSummary;
}
