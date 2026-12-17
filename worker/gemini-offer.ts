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

// Active orders hold stock and early-bird places until they expire or are cancelled.
// Late payment reports remain visible, but only reserve stock when confirmed.
export const geminiOfferQuery = `
  WITH gemini_orders AS (
    SELECT *, status='pending' AND expiresAt>?1 OR
      status='reported' AND reportedAt<=expiresAt AS held
    FROM orders WHERE product='gpt' AND supplierPlan='${geminiPro.id}' AND id<>?2
  ), gemini_usage AS (
    SELECT COALESCE(SUM(quantity) FILTER (WHERE paidAt IS NOT NULL),0) AS sold,
      COALESCE(SUM(quantity) FILTER (WHERE held),0) AS held,
      COALESCE(SUM(quantity) FILTER (WHERE (held OR status='processing')
        AND NOT EXISTS (SELECT 1 FROM supplier_fulfillment WHERE orderId=gemini_orders.id)),0) AS allocated
    FROM gemini_orders
  ), gemini_stock AS (
    SELECT sold, held, MAX(0, (SELECT COUNT(*) FROM inventory_cards
      WHERE product='${geminiInventory}' AND orderId IS NULL AND batchOrderId IS NULL) - allocated) AS stock
    FROM gemini_usage
  ), gemini_offer AS (
    SELECT sold, stock,
      CASE WHEN sold<${geminiPro.earlyLimit} THEN ${geminiPro.earlyPriceCents} ELSE ${geminiPro.regularPriceCents} END AS unitPriceCents,
      CASE WHEN sold<${geminiPro.earlyLimit} THEN MAX(0,${geminiPro.earlyLimit}-sold-held) ELSE stock END AS places
    FROM gemini_stock
  )`;

export async function getGeminiOffer(db: D1Database, now: number): Promise<GeminiOffer> {
  const offer = await db.prepare(`${geminiOfferQuery} SELECT * FROM gemini_offer`).bind(now, "").first<{
    sold: number; stock: number; unitPriceCents: number; places: number;
  }>();
  if (!offer) throw new Error("Gemini offer unavailable");
  const earlyBird = offer.sold < geminiPro.earlyLimit;
  return {
    sold: offer.sold, unitPriceCents: offer.unitPriceCents, earlyBird,
    available: Math.min(maxOrderQuantity, offer.stock, offer.places),
    earlyBirdHeld: earlyBird && offer.places === 0,
  };
}
