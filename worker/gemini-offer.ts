import type { D1Database } from "@cloudflare/workers-types";
import { geminiPro, maxOrderQuantity, type GeminiOffer, type GeminiSupplierStock } from "../src/lib/products";
import { LeadxusError, leadxusConfigured, leadxusQuote } from "./leadxus";

export const geminiInventory = "gemini:pro-3m";
const geminiSupplierId = "d800571c-94b6-4aa1-9a02-900f8e46b7f1";
const supplierStockTtlMs = 30_000;
let supplierStock: { expiresAt: number; result: Promise<GeminiSupplierStock> } | undefined;

export async function getGeminiSupplierStock(key: string | undefined, now: number): Promise<GeminiSupplierStock> {
  if (!leadxusConfigured(key)) return "unknown";
  if (!supplierStock || supplierStock.expiresAt <= now) {
    const result = leadxusQuote(key, geminiSupplierId).then(
      (): GeminiSupplierStock => "in_stock",
      (error: unknown): GeminiSupplierStock =>
        error instanceof LeadxusError && error.code === "PRODUCT_UNAVAILABLE" ? "out_of_stock" : "unknown",
    );
    supplierStock = { expiresAt: now + supplierStockTtlMs, result };
  }
  return supplierStock.result;
}

// Early-bird orders hold their places until they expire, are cancelled, or payment is confirmed.
export const geminiOfferQuery = `
  WITH gemini_orders AS (
    SELECT quantity, paidAt, amountCents=quantity*${geminiPro.earlyPriceCents} AS early,
      (status='pending' AND expiresAt>?1 OR status='reported' AND reportedAt<=expiresAt) AS held
    FROM orders WHERE product='gpt' AND supplierPlan='${geminiPro.id}' AND id<>?2
  ), gemini_usage AS (
    SELECT COALESCE(SUM(quantity) FILTER (WHERE paidAt IS NOT NULL),0) AS sold,
      COALESCE(SUM(quantity) FILTER (WHERE early AND paidAt IS NOT NULL),0) AS earlySold,
      COALESCE(SUM(quantity) FILTER (WHERE early AND held),0) AS earlyHeld
    FROM gemini_orders
  ), gemini_offer AS (
    SELECT sold, earlySold, MAX(0,${geminiPro.earlyLimit}-earlySold-earlyHeld) AS places
    FROM gemini_usage
  )`;

export async function getGeminiOffer(db: D1Database, now: number): Promise<GeminiOffer> {
  const offer = await db.prepare(`${geminiOfferQuery} SELECT * FROM gemini_offer`).bind(now, "").first<{
    sold: number; earlySold: number; places: number;
  }>();
  if (!offer) throw new Error("Gemini offer unavailable");
  const earlyBird = offer.places > 0;
  return {
    sold: offer.sold,
    unitPriceCents: earlyBird ? geminiPro.earlyPriceCents : geminiPro.regularPriceCents,
    earlyBird,
    available: maxOrderQuantity,
    earlyRemaining: offer.places,
    earlyBirdHeld: offer.earlySold < geminiPro.earlyLimit && !earlyBird,
  };
}
