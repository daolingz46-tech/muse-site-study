import { connectOwner, publishPartner } from "./partner-events";
import { publicPages } from "../src/lib/seo";
const publicPaths = new Set(Object.keys(publicPages).map(page=>page.slice(0,-1)));
export { PartnerEvents } from "./partner-events";
import { markAgentCheckout, recordSelfOrder } from "./self-purchase";
import { businessDay, profitDays, profitQuery, reviewFilter, reviewRange } from "./daily-profit";
import { ApplicationError, listApplications, reviewApplication } from "./partner-applications";
import {access as agentAccess,address,invite,prepareInvitation} from "./agent-access";
import { manageFactors, signInKey, signInOptions, verifyFactor } from "./admin-factors";
import { aliyunReady, sendAliyunCode, type AliyunSms } from "./aliyun-sms";
import { isSiteSkin, type SkinSetting } from "../src/lib/site-skin";
import { hongyun, HongyunError } from "./hongyun";
import { isMuseAccount, parseStockCards } from "../src/lib/stock-cards";
import { muse310, museOld, newAccountDetails, newInviteLimit, oldInviteLimit, token30, token30Key, token30Title } from "../src/lib/products";
import { memberShare, type ShareMode, type EarningsEstimate, type StockStatus } from "../src/lib/agent-earnings";
import { secureResponse } from "./security-headers";
import {linkCheckoutTraffic, orderTraffic, recordTraffic, trafficReport} from "./traffic";
import { buildPushPayload, type PushSubscription } from "@block65/webcrypto-web-push";
import { geminiInventory, geminiOfferQuery, getGeminiOffer, getGeminiSupplierStock } from "./gemini-offer";
import { displaySection } from "../src/lib/catalog-order";
import { orderedTabs, storeTabs } from "../src/lib/store-tabs";
import { queueStandardBonus, reverseBonusStatements } from "./partner-bonus";
import { activateMembership, apiMembershipAvailable, membershipAvailable } from "./paid-partners";
import { validDeliveryAddress } from "../src/lib/delivery-address";
import { partnerMemberships, partnerUpgradePlans, christmasGift, christmasPartnerGift, codexPhone, geminiPaymentKey, geminiPro, gmailAccount, tokenPlans, retiredTokenPlans, maxOrderQuantity, accountPriceCents, accountTitle } from "../src/lib/products";
import { defaultAnnouncement, isAnnouncementTheme, isSafeAnnouncementHref, normalizeAnnouncement, type SiteAnnouncement } from "../src/lib/announcement";
import { GPT_SUPPLIER_PRODUCTS, MUSE_ACCOUNT_SUPPLIER, MUSE_BASIC_SUPPLIER, SUPPLIER_BACKUPS, supplierRequest } from "./supplier16688";
import { cleanInstructions, deliveryEmail } from "./delivery-email";
import { previousPlusProductId, leadxusListing, leadxusCatalog, LeadxusError, leadxusConfigured, leadxusCostCents, leadxusProduct, leadxusQuote, placeLeadxusOrder, readLeadxusOrder } from "./leadxus";
import { deriveAgentPassword, payoutDueAt } from "./agent-ledger";
import { agentBalance, commissionReconciliation, withdrawalReservation } from "./agent-finance";

import { consumeTelegramAdminTicket, createTelegramAdminLink, telegramAdminEntry } from "./telegram-admin";
import { applyCommissionControl, type CommissionControlAction } from "./commission-controls";

import { syncTelegramOrders, telegramOrderWebhook, type TelegramOrderEnv } from "./telegram-orders";
import { SALES_BASE_AT, SALES_BASE_TOTAL, salesAutoGrowth } from "./sales-growth";
import {
  consultVibePayPurchase,
  isVibePayChargeReadyForAmount,
  isVibePayConsultReadyForAmount,
  queryVibePayCharge,
  vibePayConfigured,
  vibePayOutProductIdForKey,
  vibePayProductsMap,
  VibePayError,
  type VibePayChargeInfo,
  type VibePayEnv,
} from "./vibepay";

type EdgeLimit = { limit(input: {key:string}): Promise<{success:boolean}> };
type Env = TelegramOrderEnv & AliyunSms & VibePayEnv & { OWNER_NOTIFICATION_EMAIL?: string; SUPPLIER_SUPPORT_EMAIL?: string; PARTNER_EVENTS?: import("@cloudflare/workers-types").DurableObjectNamespace; ADMIN_FACTOR_KEY?: string; ADMIN_PHONE_HASHES?: string; AGENT_SMS_ENABLED?: string; ADMIN_LOGIN_MODE?: string; ADMIN_PHONES?: string; ADMIN_SMS_URL?: string; ADMIN_SMS_TOKEN?: string; notifySecurity?: () => void; ACCESS_LIMIT?: EdgeLimit; EMAIL_LIMIT?: EdgeLimit; HONGYUN_API_KEY?: string; ASSETS: { fetch(request: Request): Promise<Response> }; ADMIN_PASSWORD_HASH: string; RESEND_API_KEY?: string; GMAIL_SCRIPT_URL?: string; GMAIL_SCRIPT_TOKEN?: string; PUSH_PUBLIC_KEY?: string; PUSH_PRIVATE_KEY?: string; SUPPLIER_APP_ID?: string; SUPPLIER_SECRET?: string; LEADXUS_RESELLER_API_KEY?: string; MUSE310_REDEEM_URL?: string };
type ExecutionContextLike = { waitUntil(promise: Promise<unknown>): void };
type Row = {
  christmasGift: number | null;
  partnerGift: number | null;
  id: string; paymentTailCents: number | null; requestHash: string; inputHash: string; tokenHash: string; code: string;
  product: "muse" | "muse-token" | "gpt" | "partner"; supplierPlan: string | null; supplierProvider: string | null; title: string; amountCents: number; quantity: number; target: string;
  method: "wechat" | "alipay"; status: string; createdAt: number; expiresAt: number;
  reportedAt: number | null; paidAt: number | null; completedAt: number | null;
  reference: string | null; delivery: string | null; updatedAt: number; stockIssue: number; contactEmail: string | null; customGoodsNo:string|null; customInstructions:string|null;
};
class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }
const json = (data: unknown, status = 200, headers: Record<string, string> = {}) => Response.json(data, {
  status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", ...headers },
});
const hash = async (value: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))), b => b.toString(16).padStart(2, "0")).join("");
function str(value: unknown, max = 128) { return typeof value === "string" && value.trim().length <= max ? value.trim() : ""; }
type TutorialBlock = { type: "text"; content: string } | { type: "image"; url: string; caption: string };
type DeliveryFile = { id: string; orderId: string; name: string; mime: string; size: number; uploadedBytes: number };
const maxFileBytes = 15_000_000, maxMailBytes = 20_000_000, chunkBytes = 1_000_000;
const fileTypes = new Set(["image/png", "image/jpeg", "image/webp", "image/gif", "video/mp4", "video/quicktime", "video/webm"]);
const tutorialImagePattern = /^https:\/\/musetoken\.store\/api\/tutorial-images\/[a-f0-9-]{36}$/;
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
async function readSiteAnnouncement(db: Env["DB"]): Promise<SiteAnnouncement> {
  try {
    const row = await db.prepare("SELECT enabled,badge,message,ctaLabel,ctaHref,theme,dismissible,updatedAt FROM site_announcement WHERE id='primary'")
      .first<Record<string, unknown>>();
    return normalizeAnnouncement(row) ?? defaultAnnouncement;
  } catch {
    return defaultAnnouncement;
  }
}
async function saveSiteAnnouncement(db: Env["DB"], input: Record<string, unknown>): Promise<SiteAnnouncement> {
  const enabled = Boolean(input.enabled);
  const badge = str(input.badge, 24);
  const message = str(input.message, 180);
  const ctaLabel = str(input.ctaLabel, 24);
  const ctaHref = str(input.ctaHref, 300);
  const theme = isAnnouncementTheme(input.theme) ? input.theme : "muse-blue";
  const dismissible = input.dismissible === undefined ? true : Boolean(input.dismissible);
  if (enabled && !message) throw new HttpError(400, "开启公告栏时必须填写公告文案");
  if (!isSafeAnnouncementHref(ctaHref)) throw new HttpError(400, "跳转链接仅支持站内路径（如 /gemini/）或 https:// 网址");
  if (ctaLabel && !ctaHref) throw new HttpError(400, "填写按钮文字后，请同时填写跳转链接");
  const now = Date.now();
  await db.prepare("CREATE TABLE IF NOT EXISTS site_announcement (id TEXT PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 1, badge TEXT NOT NULL DEFAULT '', message TEXT NOT NULL DEFAULT '', ctaLabel TEXT NOT NULL DEFAULT '', ctaHref TEXT NOT NULL DEFAULT '', theme TEXT NOT NULL DEFAULT 'muse-blue', dismissible INTEGER NOT NULL DEFAULT 1, updatedAt INTEGER NOT NULL)").run();
  await db.prepare("INSERT INTO site_announcement(id,enabled,badge,message,ctaLabel,ctaHref,theme,dismissible,updatedAt) VALUES('primary',?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET enabled=excluded.enabled,badge=excluded.badge,message=excluded.message,ctaLabel=excluded.ctaLabel,ctaHref=excluded.ctaHref,theme=excluded.theme,dismissible=excluded.dismissible,updatedAt=excluded.updatedAt")
    .bind(enabled ? 1 : 0, badge, message, ctaLabel, ctaHref, theme, dismissible ? 1 : 0, now).run();
  return { enabled, badge, message, ctaLabel, ctaHref, theme, dismissible, updatedAt: now };
}
function validateTutorial(value: unknown): TutorialBlock[] {
  if (!Array.isArray(value) || value.length > 30) throw new HttpError(400, "教程内容最多 30 段");
  return value.map(item => {
    if (!item || typeof item !== "object") throw new HttpError(400, "教程段落格式不正确");
    if (item.type === "text") { const content = str(item.content, 2000); if (!content) throw new HttpError(400, "请填写文字内容"); return { type: "text", content }; }
    if (item.type === "image") { const url = str(item.url, 200), caption = str(item.caption, 120); if (!tutorialImagePattern.test(url)) throw new HttpError(400, "请先上传教程图片"); return { type: "image", url, caption }; }
    throw new HttpError(400, "教程段落格式不正确");
  });
}
async function readImage(request: Request): Promise<Uint8Array> {
  const max = 700_000;
  if (Number(request.headers.get("Content-Length")) > max) throw new HttpError(413, "图片请控制在 700 KB 以内");
  const reader = request.body?.getReader(); if (!reader) throw new HttpError(400, "请选择图片");
  const parts: Uint8Array[] = []; let size = 0;
  while (true) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > max) { await reader.cancel(); throw new HttpError(413, "图片请控制在 700 KB 以内"); } parts.push(value); }
  const bytes = new Uint8Array(size); let offset = 0; for (const part of parts) { bytes.set(part, offset); offset += part.length; }
  return bytes;
}
async function readFileChunk(request: Request): Promise<Uint8Array> {
  if (Number(request.headers.get("Content-Length")) > chunkBytes) throw new HttpError(413, "附件分片过大");
  const reader = request.body?.getReader(); if (!reader) throw new HttpError(400, "请选择附件");
  const parts: Uint8Array[] = []; let size = 0;
  while (true) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > chunkBytes) { await reader.cancel(); throw new HttpError(413, "附件分片过大"); } parts.push(value); }
  if (!size) throw new HttpError(400, "附件为空");
  const bytes = new Uint8Array(size); let offset = 0; for (const part of parts) { bytes.set(part, offset); offset += part.length; }
  return bytes;
}
function base64(bytes: Uint8Array) { let binary = ""; for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(binary); }
function hexToBase64Url(hex: string) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return base64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function fileBytes(env: Env, id: string, size: number): Promise<Uint8Array> {
  const chunks = await env.DB.prepare("SELECT data FROM delivery_file_chunks WHERE fileId=? ORDER BY part").bind(id).all<{ data: string }>();
  const output = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks.results) { const data = atob(chunk.data); for (let i = 0; i < data.length; i++) output[offset++] = data.charCodeAt(i); }
  if (offset !== size) throw new Error("delivery_file_incomplete");
  return output;
}
// Keep the mail bridge's 64-hex URL format. Only the bridge fetches this attachment.
async function fileSignature(env: Env, id: string, expiry = (Date.now()+600_000).toString(16).padStart(12,"0")) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw",encoder.encode(env.GMAIL_SCRIPT_TOKEN || env.ADMIN_PASSWORD_HASH),
    {name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const mac = await crypto.subtle.sign("HMAC",key,encoder.encode(`delivery-file:${id}:${expiry}`));
  return expiry + Array.from(new Uint8Array(mac,0,26),b=>b.toString(16).padStart(2,"0")).join("");
}
function same(a: string, b: string) { let diff = a.length ^ b.length; for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ (b.charCodeAt(i) || 0); return diff === 0; }
async function body(request: Request, maxSize = 8192): Promise<Record<string, unknown>> {
  if (!request.headers.get("Content-Type")?.startsWith("application/json")) throw new HttpError(415, "请求格式错误");
  if (Number(request.headers.get("Content-Length")) > maxSize) throw new HttpError(413, "请求内容过长");
  const reader = request.body?.getReader(); let size = 0; const chunks: Uint8Array[] = [];
  if (!reader) throw new HttpError(400, "缺少请求内容");
  while (true) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > maxSize) { await reader.cancel(); throw new HttpError(413, "请求内容过长"); } chunks.push(value); }
  const bytes = new Uint8Array(size); let offset = 0; for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  try { const value = JSON.parse(new TextDecoder().decode(bytes)); if (!value || Array.isArray(value) || typeof value !== "object") throw Error(); return value; }
  catch { throw new HttpError(400, "请求内容无效"); }
}
// Store counts only. The normal rate-limit cleanup removes expired windows.
async function noteIncident(env: Env, kind: "login" | "purchase") {
  const now = Date.now();
  try {
    const incident = await env.DB.prepare(`INSERT INTO rate_limits(key,hits,expiresAt) VALUES(?,1,?)
      ON CONFLICT(key) DO UPDATE SET hits=CASE WHEN expiresAt<=? THEN 1 ELSE hits+1 END,
      expiresAt=CASE WHEN expiresAt<=? THEN excluded.expiresAt ELSE expiresAt END RETURNING hits,expiresAt`)
      .bind("incident:"+kind,now+900000,now,now).first<{hits:number;expiresAt:number}>();
    if (incident?.hits !== (kind==="login" ? 5 : 1)) return;
    const queued = await env.DB.prepare("INSERT OR IGNORE INTO security_push_queue(kind,windowEnd,endpoint,nextAttemptAt) SELECT ?,?,endpoint,? FROM security_push_devices")
      .bind(kind,incident.expiresAt,now).run();
    if (queued.meta.changes) env.notifySecurity?.();
  } catch { console.error("incident_counter_failed"); }
}

async function limit(env: Env, request: Request, action: string, max: number, seconds: number) {
  const now = Date.now(); const key = await hash(`${action}:${request.headers.get("CF-Connecting-IP") || "local"}:${Math.floor(now / (seconds * 1000))}`);
  const row = await env.DB.prepare("INSERT INTO rate_limits(key,hits,expiresAt) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET hits=hits+1 RETURNING hits").bind(key, now + seconds * 1000).first<{ hits: number }>();
  if (!row || row.hits > max) throw new HttpError(429, "操作频繁，请稍后再试");
}
const buyerEmailSql = "lower(CASE WHEN product='muse-token' THEN contactEmail ELSE target END)";
async function readSkin(env: Env): Promise<SkinSetting> {
  const row = await env.DB.prepare("SELECT skin, revision FROM site_skin WHERE id=1").first<SkinSetting>();
  if (!row || !isSiteSkin(row.skin)) throw new HttpError(503, "暂时无法读取全站皮肤");
  return row;
}

// Start the public theme read alongside the asset fetch. A delayed theme
// must not block the document. skin.js retries when no revision is present.
async function documentSkin(env: Env): Promise<SkinSetting | null> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      readSkin(env).catch(()=>null),
      new Promise<null>(resolve=>{timeout=setTimeout(()=>resolve(null),300);}),
    ]);
  } finally {
    clearTimeout(timeout);
  }
}

async function tabOrder(env: Env) {
  const row=await env.DB.prepare("SELECT tabs FROM store_navigation WHERE id=1").first<{tabs:string}>();
  return {tabs: (orderedTabs(row && JSON.parse(row.tabs)) ?? storeTabs).map(t=>t.id)};
}

const historyLifetime = 5 * 60_000;
const historyHeaders = { "Cache-Control": "private, no-store" };

async function historyDigest(secret: string, message: string) {
  const bytes = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", bytes.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return base64(new Uint8Array(await crypto.subtle.sign("HMAC", key, bytes.encode(message))));
}

async function emailHistory(env: Env, request: Request, input: Record<string, unknown>, ctx: ExecutionContextLike) {
  const email = str(input.email, 254).toLowerCase();
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) throw new HttpError(400, "请填写有效的下单邮箱");
  const emailHash = await hash(email);
  const now = Date.now();
  const secret = env.GMAIL_SCRIPT_TOKEN || env.RESEND_API_KEY;
  if (!secret || !hasEmailConfig(env)) throw new HttpError(503, "邮箱验证暂不可用，请稍后重试");
  const proof = (id: string, code: string) => historyDigest(secret, ["order-history",emailHash,id,code].join(":"));

  if (input.action === "send") {
    await limit(env, request, "history-send", 8, 3600);
    const id = crypto.randomUUID();
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
    const challenge = id + ":" + await proof(id, code);
    const issued = await env.DB.prepare(`INSERT INTO order_email_challenges(emailHash,codeHash,issuedAt) VALUES(?,?,?)
      ON CONFLICT(emailHash) DO UPDATE SET codeHash=excluded.codeHash,issuedAt=excluded.issuedAt,attempts=0
      WHERE issuedAt<=?`).bind(emailHash, challenge, now, now-60000).run();
    if (!issued.meta.changes) throw new HttpError(429, "请间隔 60 秒再获取验证码");
    // The response does not disclose whether this mailbox has orders.
    ctx.waitUntil((async () => {
      try {
        const exists = await env.DB.prepare(`SELECT 1 FROM orders WHERE ${buyerEmailSql}=? LIMIT 1`).bind(email).first();
        if (!exists) {
          await env.DB.prepare("UPDATE order_email_challenges SET attempts=5 WHERE emailHash=? AND codeHash=?").bind(emailHash, challenge).run();
          return;
        }
        const text = "你的订单查询验证码为 " + code + "，5 分钟内有效。验证后可查看已发货的卡密，请勿转发。如非本人操作，请忽略。";
        await sendEmail(env, "history:"+id, "卡密大王 · 订单查询验证码",
          '<h2>邮箱查订单</h2><p style="font-size:28px;letter-spacing:5px">' + code + '</p><p>5 分钟内有效。验证后可查看已发货的卡密，请勿转发。如非本人操作，请忽略。</p>',
          text, email, [], "buyer_delivery");
        return;
      } catch { console.error("history_mail_failed"); }
      await env.DB.prepare("UPDATE order_email_challenges SET attempts=5 WHERE emailHash=? AND codeHash=?").bind(emailHash, challenge).run();
    })());
    return json({ id }, 200, historyHeaders);
  }

  if (input.action === "end") {
    await limit(env, request, "history-end", 30, 3600);
    const access = str(input.access, 64);
    if (!/^[a-f0-9-]{36}$/.test(access)) throw new HttpError(403, "请先验证邮箱");
    await env.DB.prepare("UPDATE order_email_challenges SET codeHash='closed' WHERE emailHash=? AND codeHash=?")
      .bind(emailHash, "view:" + await hash(access)).run();
    return json({ok:true}, 200, historyHeaders);
  }
  if (input.action === "statuses") {
    await limit(env, request, "history-statuses", 120, 600);
    const access = str(input.access, 64);
    if (!/^[a-f0-9-]{36}$/.test(access)) throw new HttpError(403, "请先验证邮箱");
    const session = "view:" + await hash(access);
    const valid = await env.DB.prepare("SELECT 1 FROM order_email_challenges WHERE emailHash=? AND codeHash=? AND issuedAt>?")
      .bind(emailHash,session,now-historyLifetime).first();
    if (!valid) throw new HttpError(403, "验证已过期，请重新验证邮箱");
    const rows = await env.DB.prepare(`SELECT code, CASE WHEN status='pending' AND expiresAt<=? THEN 'expired' ELSE status END AS status
      FROM orders WHERE ${buyerEmailSql}=? ORDER BY createdAt DESC LIMIT 100`).bind(now,email).all();
    return json({orders:rows.results},200,historyHeaders);
  }
  if (input.action === "delivery") {
    await limit(env, request, "history-delivery", 120, 600);
    const access = str(input.access, 64), orderCode = str(input.orderCode, 4);
    if (!/^[a-f0-9-]{36}$/.test(access) || !/^\d{4}$/.test(orderCode)) throw new HttpError(403, "请先验证邮箱");
    const session = "view:" + await hash(access);
    const row = await env.DB.prepare(`SELECT id,delivery FROM orders WHERE code=? AND ${buyerEmailSql}=?
      AND status='complete' AND paidAt IS NOT NULL AND EXISTS (
        SELECT 1 FROM order_email_challenges WHERE emailHash=? AND codeHash=? AND issuedAt>?
      )`).bind(orderCode,email,emailHash,session,now-historyLifetime).first<{id:string;delivery:string|null}>();
    if (!row) throw new HttpError(403, "验证已过期或订单不可查看，请重新验证邮箱");
    // Only messages confirmed sent to the buyer. Never expose internal notes or unsent stock.
    const sent = await env.DB.prepare("SELECT text FROM delivery_history WHERE orderId=? AND state='sent' ORDER BY createdAt DESC, rowid DESC")
      .bind(row.id).all<{text:string}>();
    const messages = sent.results.map(entry=>entry.text);
    if (!messages.length && row.delivery) {
      const legacy = JSON.parse(row.delivery) as Record<string,unknown>;
      if (legacy?.email && legacy.password && legacy.codeUrl) {
        messages.push(`账号邮箱：${legacy.email}\n密码：${legacy.password}\n接码链接：${legacy.codeUrl}`);
      }
    }
    return json({ messages }, 200, historyHeaders);
  }

  if (input.action !== "verify") throw new HttpError(403, "请先获取邮箱验证码");
  await limit(env, request, "history-verify", 30, 3600);
  const id = str(input.id, 36), code = str(input.code, 6);
  if (!/^\d{6}$/.test(code) || !/^[a-f0-9-]{36}$/.test(id)) throw new HttpError(400, "请填写 6 位邮箱验证码");
  const expected = id + ":" + await proof(id, code);
  const access = crypto.randomUUID(), session = "view:" + await hash(access);
  // Consume once, including when two requests arrive concurrently. A stale challenge
  // cannot use up the attempts on a more recently issued code.
  const result = await env.DB.prepare(`UPDATE order_email_challenges SET
    attempts=CASE WHEN codeHash=? THEN 5 ELSE attempts+1 END,
    issuedAt=CASE WHEN codeHash=? THEN ? ELSE issuedAt END,
    codeHash=CASE WHEN codeHash=? THEN ? ELSE codeHash END
    WHERE emailHash=? AND substr(codeHash,1,36)=? AND attempts<5 AND issuedAt>? RETURNING codeHash`)
    .bind(expected,expected,now,expected,session,emailHash,id,now-historyLifetime).first<{codeHash:string}>();
  if (!result || !same(result.codeHash,session)) throw new HttpError(400, "验证码错误或已失效，请检查最新邮件或重新获取");
  const rows=await env.DB.prepare(`SELECT code,title,amountCents,quantity,createdAt,
    CASE WHEN status='pending' AND expiresAt<=? THEN 'expired' ELSE status END AS status,
    (SELECT json_object('wechat',s.wechat,'qq',s.qq,'qrKey',s.qrKey)
      FROM agent_order_attribution t JOIN active_agent_links a ON a.id=t.memberId OR a.id=t.agentId
      JOIN agent_support s ON s.agentId=a.id WHERE t.orderId=orders.id
      ORDER BY a.id=t.memberId DESC LIMIT 1) AS support
    FROM orders WHERE ${buyerEmailSql}=? ORDER BY createdAt DESC LIMIT 100`)
    .bind(Date.now(),email).all<{code:string;title:string;amountCents:number;quantity:number;createdAt:number;status:string;support:string|null}>();
  const orders=rows.results.map(({support,...summary})=>({...summary,support:support?JSON.parse(support):undefined}));
  return json({orders,access},200,historyHeaders);
}

async function expire(env: Env, maintenance=false) {
  const now = Date.now();
  const pending=env.DB.prepare("UPDATE orders SET status='expired',updatedAt=? WHERE status='pending' AND expiresAt<=?").bind(now,now);
  // Only the order expiry affects checkout availability. The scheduled task
  // purges old login records, challenges and rate counters independently.
  if (!maintenance) { await pending.run(); return; }
  await env.DB.batch([
    pending,
    env.DB.prepare("DELETE FROM admin_login_history WHERE created<?").bind(now-30*86400000),
    env.DB.prepare("DELETE FROM admin_challenges WHERE expires<?").bind(now),
    env.DB.prepare("DELETE FROM sessions WHERE expiresAt<?").bind(now),
    env.DB.prepare("DELETE FROM order_email_challenges WHERE issuedAt<?").bind(now-600000),
    env.DB.prepare("DELETE FROM rate_limits WHERE expiresAt<?").bind(now),
  ]);
}
async function queueOrderEmail(env: Env, order: Row, eventType: "created" | "reported", ctx: ExecutionContextLike) {
  const id = `${order.id}:${eventType}`, now = Date.now();
  if (order.product==="partner" && hasEmailConfig(env)) {
    // Insert and claim in one write. Only the winning request sends, and the outbox
    // remains eligible for retry if this worker exits before delivery.
    const claim=await env.DB.prepare("INSERT OR IGNORE INTO email_outbox(id,orderId,eventType,attempts,nextAttemptAt,createdAt) VALUES(?,?,?,1,?,?)")
      .bind(id,order.id,eventType,now+60000,now).run();
    if (claim.meta.changes) ctx.waitUntil(deliverOrderEmail(env,{id,orderId:order.id,eventType,attempts:0},order));
    return;
  }
  await env.DB.prepare("INSERT OR IGNORE INTO email_outbox(id,orderId,eventType,nextAttemptAt,createdAt) VALUES(?,?,?,?,?)").bind(id, order.id, eventType, now, now).run();
  if (hasEmailConfig(env)) ctx.waitUntil(sendOrderEmails(env));
}
function hasEmailConfig(env: Env) { return Boolean(env.RESEND_API_KEY || (env.GMAIL_SCRIPT_URL && env.GMAIL_SCRIPT_TOKEN)); }
async function hasBuyerDelivery(env: Env) {
  if (env.RESEND_API_KEY && !env.GMAIL_SCRIPT_URL) return true;
  if (!env.GMAIL_SCRIPT_URL || !env.GMAIL_SCRIPT_TOKEN) return false;
  try {
    const response = await fetch(env.GMAIL_SCRIPT_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: env.GMAIL_SCRIPT_TOKEN, purpose: "capability_probe" }), redirect: "follow", signal: AbortSignal.timeout(8000) });
    const result = await response.json().catch(() => null) as { buyerDelivery?: boolean } | null;
    return response.ok && result?.buyerDelivery === true;
  } catch { return false; }
}
async function hasAttachmentDelivery(env: Env) {
  if (env.RESEND_API_KEY && !env.GMAIL_SCRIPT_URL) return true;
  if (!env.GMAIL_SCRIPT_URL || !env.GMAIL_SCRIPT_TOKEN) return false;
  try {
    const response = await fetch(env.GMAIL_SCRIPT_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: env.GMAIL_SCRIPT_TOKEN, purpose: "capability_probe" }), redirect: "follow", signal: AbortSignal.timeout(8000) });
    const result = await response.json().catch(() => null) as { attachments?: boolean } | null;
    return response.ok && result?.attachments === true;
  } catch { return false; }
}
async function sendEmail(env: Env, id: string, subject: string, html: string, text: string, to = env.OWNER_NOTIFICATION_EMAIL, files: DeliveryFile[] = [], purpose: "owner_notice" | "buyer_delivery" = "owner_notice") {
  if (!to || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(to)) throw new Error("recipient_not_configured");
  if (purpose==="owner_notice" && to!==env.OWNER_NOTIFICATION_EMAIL) throw new Error("owner_recipient_invalid");
  if (env.GMAIL_SCRIPT_URL && env.GMAIL_SCRIPT_TOKEN) {
    const attachments = await Promise.all(files.map(async file => ({ name: file.name, url: `https://musetoken.store/api/delivery-files/${file.id}?signature=${await fileSignature(env, file.id)}` })));
    const response = await fetch(env.GMAIL_SCRIPT_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, token: env.GMAIL_SCRIPT_TOKEN, to, purpose, subject, html, text, attachments }), redirect: "follow" });
    const result = await response.json().catch(() => null) as { ok?: boolean; message?: string } | null;
    if (!response.ok || !result?.ok) throw new Error(`gmail_script_${response.status}_${result?.message || "failed"}`);
    return;
  }
  if (!env.RESEND_API_KEY) throw new Error("email_not_configured");
  const attachments = await Promise.all(files.map(async file => ({ filename: file.name, content: base64(await fileBytes(env, file.id, file.size)) })));
  const response = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": id }, body: JSON.stringify({ from: "Muse 商店 <onboarding@resend.dev>", to: [to], subject, html, text, attachments }) });
  if (!response.ok) throw new Error(`resend_${response.status}`);
}
async function sendWithdrawalNotices(env: Env) {
  if (!hasEmailConfig(env)) return;
  const now=Date.now();
  const rows=await env.DB.prepare("SELECT withdrawalId,attempts FROM withdrawal_notice_outbox WHERE sentAt IS NULL AND nextAttemptAt<=? ORDER BY nextAttemptAt LIMIT 5").bind(now).all<{withdrawalId:string;attempts:number}>();
  for (const item of rows.results) {
    const claim=await env.DB.prepare("UPDATE withdrawal_notice_outbox SET attempts=attempts+1,nextAttemptAt=? WHERE withdrawalId=? AND sentAt IS NULL AND nextAttemptAt<=?").bind(now+60000,item.withdrawalId,now).run(); if (!claim.meta.changes) continue;
    try {
      const row=await env.DB.prepare("SELECT a.name,w.amountCents,p.method FROM agent_withdrawals w JOIN agents a ON a.id=w.agentId LEFT JOIN agent_payout_codes p ON p.id=w.payoutCodeId WHERE w.id=?").bind(item.withdrawalId).first<{name:string;amountCents:number;method:string}>(); if (!row) throw new Error("withdrawal_missing");
      const safeName=row.name.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;", "'":"&#39;"}[c]!));
      const method=row.method === "alipay" ? "支付宝" : "微信", amount=(row.amountCents/100).toFixed(2);
      await sendEmail(env,`withdrawal:${item.withdrawalId}`,`代理提现申请：${row.name}`,`<p>代理：${safeName}</p><p>提现金额：¥${amount}</p><p>收款方式：${method}</p><p><a href="https://musetoken.store/admin/?view=payout-review">查看并审核提现</a></p>`,`代理：${row.name}\n提现金额：¥${amount}\n收款方式：${method}\n工作台：https://musetoken.store/admin/?view=payout-review`);
      await env.DB.prepare("UPDATE withdrawal_notice_outbox SET sentAt=? WHERE withdrawalId=?").bind(Date.now(),item.withdrawalId).run();
    } catch { await env.DB.prepare("UPDATE withdrawal_notice_outbox SET nextAttemptAt=? WHERE withdrawalId=? AND sentAt IS NULL").bind(Date.now()+Math.min(3600000,15000*2**Math.min(item.attempts,8)),item.withdrawalId).run(); }
  }
}
type OrderNotice={id:string;orderId:string;eventType:string;attempts:number};
type NoticeOrder=Pick<Row,"product"|"supplierPlan"|"id"|"code"|"title"|"amountCents"|"method"|"status">;
async function sendOrderEmails(env: Env) {
  if (!hasEmailConfig(env)) return;
  const now=Date.now();
  const pending=await env.DB.prepare("SELECT id,orderId,eventType,attempts FROM email_outbox WHERE sentAt IS NULL AND nextAttemptAt<=? ORDER BY createdAt LIMIT 5").bind(now).all<OrderNotice>();
  for(const item of pending.results) {
    const claimed=await env.DB.prepare("UPDATE email_outbox SET attempts=attempts+1,nextAttemptAt=? WHERE id=? AND sentAt IS NULL AND nextAttemptAt<=?").bind(now+60000,item.id,now).run();
    if(claimed.meta.changes) await deliverOrderEmail(env,item);
  }
}

async function deliverBonusInvitations(env: Env, orderId?: string) {
  if (!hasEmailConfig(env)) return;
  const now = Date.now();
  const due = await env.DB.prepare(`SELECT orderId,email,attempts FROM eligible_partner_bonuses
    WHERE sentAt IS NULL AND nextAttemptAt<=? AND attempts<8 AND (? IS NULL OR orderId=?)
    ORDER BY nextAttemptAt LIMIT 5`).bind(now,orderId ?? null,orderId ?? null)
    .all<{orderId:string;email:string;attempts:number}>();
  await Promise.all(due.results.map(async item => {
    const invitation = await prepareInvitation(item.email,(email,subject,html,text)=>
      sendEmail(env,"bonus:"+item.orderId+":"+item.attempts,subject,html,text,email,[],"buyer_delivery"),true);
    const lock = await env.DB.prepare(`UPDATE partner_bonus_claims SET invitation=?,expires=?,attempts=attempts+1,nextAttemptAt=?
      WHERE orderId=? AND sentAt IS NULL AND nextAttemptAt<=? AND attempts=?
        AND orderId IN (SELECT orderId FROM eligible_partner_bonuses WHERE orderId=?)`)
      .bind(invitation.hash,invitation.expires,now+120000,item.orderId,now,item.attempts,item.orderId).run();
    if (!lock.meta.changes) return;
    try {
      await invitation.deliver();
      await env.DB.prepare("UPDATE partner_bonus_claims SET sentAt=? WHERE orderId=? AND invitation=?")
        .bind(Date.now(),item.orderId,invitation.hash).run();
    } catch {
      await env.DB.prepare("UPDATE partner_bonus_claims SET nextAttemptAt=? WHERE orderId=? AND invitation=? AND sentAt IS NULL")
        .bind(Date.now()+Math.min(3600000,60000*2**item.attempts),item.orderId,invitation.hash).run();
    }
  }));
}

// Drain pre-migration invitations. New mail never persists the activation URL.
async function sendPartnerBonusMails(env: Env) {
  if (!hasEmailConfig(env)) return;
  const now = Date.now();
  const rows = await env.DB.prepare(`SELECT id,applicationId,email,subject,html,text,attempts
    FROM partner_bonus_mail WHERE sentAt IS NULL AND nextAttemptAt<=? ORDER BY nextAttemptAt LIMIT 5`)
    .bind(now).all<{id:string;applicationId:string;email:string;subject:string;html:string;text:string;attempts:number}>();
  for (const item of rows.results) {
    const claim = await env.DB.prepare(`UPDATE partner_bonus_mail SET attempts=attempts+1,nextAttemptAt=?
      WHERE id=? AND sentAt IS NULL AND nextAttemptAt<=?`).bind(now+60000,item.id,now).run();
    if (!claim.meta.changes) continue;
    try {
      await sendEmail(env,"partner-bonus-mail:"+item.id,item.subject,item.html,item.text,item.email,[],"buyer_delivery");
      await env.DB.batch([
        env.DB.prepare("UPDATE partner_bonus_mail SET sentAt=?,lastError=NULL,html='',text='' WHERE id=?").bind(Date.now(),item.id),
        env.DB.prepare("UPDATE partner_applications SET mailState='sent',mailAt=? WHERE id=?").bind(Date.now(),item.applicationId),
      ]);
    } catch {
      const message = "send_failed";
      await env.DB.batch([
        env.DB.prepare("UPDATE partner_bonus_mail SET nextAttemptAt=?,lastError=? WHERE id=? AND sentAt IS NULL")
          .bind(Date.now()+Math.min(3600000,15000*2**Math.min(item.attempts,8)),message,item.id),
        env.DB.prepare("UPDATE partner_applications SET mailState='failed',mailAt=? WHERE id=?").bind(Date.now(),item.applicationId),
      ]);
    }
  }
}

async function deliverOrderEmail(env: Env,item:OrderNotice,known?:NoticeOrder) {
    try {
      const order=known ?? await env.DB.prepare("SELECT product,supplierPlan,id,code,title,amountCents,method,status FROM orders WHERE id=?").bind(item.orderId).first<NoticeOrder>();
      if (!order) throw new Error("order_missing");
      const esc = (value: string) => value.replace(/[&<>\"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[char]!);
      const autoConfirmed = item.eventType === "reported" && (order.status === "processing" || order.status === "complete");
      const partnerStatus=autoConfirmed && order.product==="partner"
        ? order.status!=="complete" ? "合伙人已收款，开通待确认" :
          order.supplierPlan?.startsWith("api-") ? "API 合伙人已付款，请安排对接" : "合伙人权益已生效" : "";
      const eventText = partnerStatus || (autoConfirmed
        ? "支付宝已自动确认收款，请前往工作台发货"
        : item.eventType === "reported" ? "买家已提交付款，请核实到账" : "有新订单，请留意后续付款");
      const subject = partnerStatus ? partnerStatus+" · "+order.title+" · "+order.code : autoConfirmed
        ? `已收款待发货：订单 ${order.code}`
        : item.eventType === "reported" ? `待核实付款：订单 ${order.code}` : `新订单：${order.title} · ${order.code}`;
      const statusText = partnerStatus || (autoConfirmed ? "支付宝已自动核款（待发货）" : item.eventType === "reported" ? "等待店主核实" : "等待买家付款");
      const html = `<div style="font-family:Arial,sans-serif;line-height:1.8;color:#202634"><h2>${esc(eventText)}</h2><p>订单码：<strong>${esc(order.code)}</strong></p><p>订单编号：${esc(order.id)}</p><p>商品：${esc(order.title)}</p><p>金额：¥${(order.amountCents / 100).toFixed(2)}</p><p>付款方式：${order.method === "wechat" ? "微信" : "支付宝"}</p><p>状态：${statusText}</p><p><a href="https://musetoken.store/admin/">打开店主工作台</a></p></div>`;
      const text = `${eventText}\n订单码：${order.code}\n订单编号：${order.id}\n商品：${order.title}\n金额：¥${(order.amountCents / 100).toFixed(2)}\n付款方式：${order.method === "wechat" ? "微信" : "支付宝"}\n状态：${statusText}\n店主工作台：https://musetoken.store/admin/`;
      await sendEmail(env, item.id, subject, html, text);
      await env.DB.prepare("UPDATE email_outbox SET sentAt=?,lastError=NULL WHERE id=?").bind(Date.now(), item.id).run();
    } catch (error) {
      const retryAt = Date.now() + Math.min(3600000, 15000 * 2 ** Math.min(item.attempts, 8));
      const reason = error instanceof Error ? error.message.slice(0, 120) : "send_failed";
      await env.DB.prepare("UPDATE email_outbox SET nextAttemptAt=?,lastError=? WHERE id=? AND sentAt IS NULL").bind(retryAt, reason, item.id).run();
    }
}
function pushSubscription(value: unknown): PushSubscription | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Partial<PushSubscription>;
  if (typeof item.endpoint !== "string" || item.endpoint.length > 2048 || !item.keys || typeof item.keys.auth !== "string" || typeof item.keys.p256dh !== "string") return null;
  try {
    const endpoint = new URL(item.endpoint);
    const host = endpoint.hostname.toLowerCase();
    if (endpoint.protocol !== "https:" || endpoint.port || !(host.endsWith(".push.apple.com") || host === "fcm.googleapis.com" || host === "updates.push.services.mozilla.com")) return null;
  } catch { return null; }
  if (!/^[\w-]{10,100}$/.test(item.keys.auth) || !/^[\w-]{60,150}$/.test(item.keys.p256dh)) return null;
  return { endpoint: item.endpoint, expirationTime: typeof item.expirationTime === "number" ? item.expirationTime : null, keys: { auth: item.keys.auth, p256dh: item.keys.p256dh } };
}
async function deliverPush(env: Env, subscription: PushSubscription, title: string, bodyText: string, tag: string) {
  if (!env.PUSH_PUBLIC_KEY || !env.PUSH_PRIVATE_KEY) throw new Error("push_not_configured");
  const payload = await buildPushPayload({ data: JSON.stringify({ title, body: bodyText, tag }), options: { ttl: 3600, urgency: "high" } }, subscription, {
    subject: "https://musetoken.store/", publicKey: env.PUSH_PUBLIC_KEY, privateKey: env.PUSH_PRIVATE_KEY,
  });
  return fetch(subscription.endpoint, { ...payload, redirect: "manual" });
}
async function queueOrderPush(env: Env, order: Row, eventType: "created" | "reported", ctx: ExecutionContextLike) {
  const now = Date.now();
  await env.DB.prepare("INSERT OR IGNORE INTO push_outbox(orderId,eventType,endpoint,nextAttemptAt,createdAt) SELECT ?,?,endpoint,?,? FROM push_subscriptions")
    .bind(order.id, eventType, now, now).run();
  if (env.PUSH_PUBLIC_KEY && env.PUSH_PRIVATE_KEY) ctx.waitUntil(sendOrderPushes(env,order.product==="partner" ? order.id : undefined));
}
async function queueAgentPush(env: Env, order: Row, ctx: ExecutionContextLike) {
  const now=Date.now();
  await env.DB.prepare("INSERT OR IGNORE INTO agent_push_outbox(orderId,agentId,endpoint,nextAttemptAt,createdAt) SELECT ?,a.agentId,s.endpoint,?,? FROM agent_order_attribution a JOIN agent_push_subscriptions s ON s.agentId=a.agentId WHERE a.orderId=?").bind(order.id,now,now,order.id).run();
  if (env.PUSH_PUBLIC_KEY && env.PUSH_PRIVATE_KEY) ctx.waitUntil(sendAgentPushes(env));
}
async function sendAgentPushes(env: Env) {
  if (!env.PUSH_PUBLIC_KEY || !env.PUSH_PRIVATE_KEY) return;
  const now=Date.now();
  const pending=await env.DB.prepare("SELECT p.orderId,p.agentId,p.endpoint,p.attempts,s.subscription,o.code FROM agent_push_outbox p JOIN agent_push_subscriptions s ON s.endpoint=p.endpoint AND s.agentId=p.agentId JOIN agent_order_attribution a ON a.orderId=p.orderId AND a.agentId=p.agentId JOIN agents ag ON ag.id=p.agentId AND ag.status='active' JOIN orders o ON o.id=p.orderId WHERE p.sentAt IS NULL AND p.nextAttemptAt<=? ORDER BY p.createdAt LIMIT 10").bind(now).all<{orderId:string;agentId:string;endpoint:string;attempts:number;subscription:string;code:string}>();
  for(const item of pending.results) {
    const claimed=await env.DB.prepare("UPDATE agent_push_outbox SET attempts=attempts+1,nextAttemptAt=? WHERE orderId=? AND agentId=? AND endpoint=? AND sentAt IS NULL AND nextAttemptAt<=?").bind(now+60000,item.orderId,item.agentId,item.endpoint,now).run();if(!claimed.meta.changes)continue;
    try { const sub=pushSubscription(JSON.parse(item.subscription));if(!sub)throw new Error("invalid_subscription");const res=await deliverPush(env,sub,"代理订单提醒",`您有一笔新订单：${item.code}。`,`agent:${item.orderId}`);
      if(res.status===404||res.status===410) await env.DB.batch([env.DB.prepare("DELETE FROM agent_push_subscriptions WHERE endpoint=? AND agentId=?").bind(item.endpoint,item.agentId),env.DB.prepare("DELETE FROM agent_push_outbox WHERE endpoint=? AND agentId=?").bind(item.endpoint,item.agentId)]);
      else if(res.ok) await env.DB.prepare("UPDATE agent_push_outbox SET sentAt=? WHERE orderId=? AND agentId=? AND endpoint=?").bind(Date.now(),item.orderId,item.agentId,item.endpoint).run(); else throw new Error("push_failed");
    } catch {await env.DB.prepare("UPDATE agent_push_outbox SET nextAttemptAt=? WHERE orderId=? AND agentId=? AND endpoint=? AND sentAt IS NULL").bind(Date.now()+Math.min(3600000,15000*2**Math.min(item.attempts,8)),item.orderId,item.agentId,item.endpoint).run();}
  }
}
async function sendSecurityPushes(env: Env) {
  if (!env.PUSH_PUBLIC_KEY || !env.PUSH_PRIVATE_KEY) return;
  const now = Date.now();
  await env.DB.prepare("DELETE FROM security_push_queue WHERE windowEnd<=?").bind(now).run();
  const pending = await env.DB.prepare(`SELECT q.kind,q.windowEnd,q.endpoint,s.subscription
    FROM security_push_queue q JOIN push_subscriptions s ON s.endpoint=q.endpoint
    WHERE q.nextAttemptAt<=? AND q.windowEnd>? AND q.attempts<3 LIMIT 20`)
    .bind(now,now).all<{kind:string;windowEnd:number;endpoint:string;subscription:string}>();
  for (const item of pending.results) {
    const id = [item.kind,item.windowEnd,item.endpoint] as const;
    const claim = await env.DB.prepare(`UPDATE security_push_queue SET attempts=attempts+1,nextAttemptAt=?
      WHERE kind=? AND windowEnd=? AND endpoint=? AND nextAttemptAt<=? AND attempts<3`)
      .bind(now+60000,...id,now).run();
    if (!claim.meta.changes) continue;
    try {
      const sub = pushSubscription(JSON.parse(item.subscription));
      if (!sub || sub.endpoint !== item.endpoint) throw new Error("invalid_subscription");
      const body = item.kind === "login" ? "工作台多次登录失败，请核实是否为本人操作。" : "采购保护已触发，请打开工作台核实。";
      const res = await deliverPush(env,sub,"工作台安全提醒",body,"security:"+item.kind+":"+item.windowEnd);
      if (res.ok || res.status === 404 || res.status === 410) {
        await env.DB.prepare("DELETE FROM security_push_queue WHERE kind=? AND windowEnd=? AND endpoint=?").bind(...id).run();
      }
    } catch { console.error("security_push_failed"); }
  }
}


async function sendOrderPushes(env: Env, priorityId?:string) {
  if (!env.PUSH_PUBLIC_KEY || !env.PUSH_PRIVATE_KEY) return;
  const now = Date.now();
  const pending = await env.DB.prepare("SELECT p.orderId,p.eventType,p.endpoint,p.attempts,s.subscription,o.code,o.title,o.status,o.product,o.supplierPlan FROM push_outbox p JOIN push_subscriptions s ON s.endpoint=p.endpoint JOIN orders o ON o.id=p.orderId WHERE p.sentAt IS NULL AND p.nextAttemptAt<=? ORDER BY (p.orderId=?) DESC,p.createdAt LIMIT 10")
    .bind(now,priorityId ?? null).all<{ supplierPlan:string|null; product:string; orderId: string; eventType: string; endpoint: string; attempts: number; subscription: string; code: string; title: string; status: string }>();
  for (const item of pending.results) {
    const claimed = await env.DB.prepare("UPDATE push_outbox SET attempts=attempts+1,nextAttemptAt=? WHERE orderId=? AND eventType=? AND endpoint=? AND sentAt IS NULL AND nextAttemptAt<=?")
      .bind(now + 60000, item.orderId, item.eventType, item.endpoint, now).run();
    if (!claimed.meta.changes) continue;
    try {
      const subscription = pushSubscription(JSON.parse(item.subscription));
      if (!subscription) throw new Error("invalid_subscription");
      const reported = item.eventType === "reported";
      const autoPaid = reported && (item.status === "processing" || item.status === "complete");
      const response = await deliverPush(
        env,
        subscription,
        autoPaid ? "支付宝已自动核款" : reported ? "买家已反馈付款" : "Muse 商店新订单",
        autoPaid && item.product==="partner" ? item.title+" · "+(item.status!=="complete"?"已收款，开通待确认":item.supplierPlan?.startsWith("api-")?"已付款，请安排接入":"已生效") : autoPaid ? `订单码 ${item.code} 已到账，请发货。` : reported ? `订单码 ${item.code}，请核实到账。` : `${item.title} · 订单码 ${item.code}`,
        `${item.orderId}:${item.eventType}`,
      );
      if (response.status === 404 || response.status === 410) {
        await env.DB.batch([env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint=?").bind(item.endpoint), env.DB.prepare("DELETE FROM push_outbox WHERE endpoint=?").bind(item.endpoint)]);
      } else if (response.ok) {
        await env.DB.prepare("UPDATE push_outbox SET sentAt=? WHERE orderId=? AND eventType=? AND endpoint=?").bind(Date.now(), item.orderId, item.eventType, item.endpoint).run();
      } else throw new Error(`push_${response.status}`);
    } catch {
      const retryAt = Date.now() + Math.min(3600000, 15000 * 2 ** Math.min(item.attempts, 8));
      await env.DB.prepare("UPDATE push_outbox SET nextAttemptAt=? WHERE orderId=? AND eventType=? AND endpoint=? AND sentAt IS NULL").bind(retryAt, item.orderId, item.eventType, item.endpoint).run();
    }
  }
}
type Support = { wechat:string; qq:string; qrKey:string|null };

async function orderSupport(env:Env, orderId:string) {
  // Use the original referral, even when the customer opens a different link.
  return await env.DB.prepare(`SELECT s.wechat,s.qq,s.qrKey FROM agent_order_attribution t
    JOIN active_agent_links a ON a.id=t.memberId OR a.id=t.agentId
    JOIN agent_support s ON s.agentId=a.id WHERE t.orderId=?
    ORDER BY a.id=t.memberId DESC LIMIT 1`).bind(orderId).first<Support>() ?? undefined;
}

async function emailSupport(env:Env, id:string) {
  const contact=await orderSupport(env,id);
  return contact ? ["售后联系",contact.wechat && "微信 "+contact.wechat,contact.qq && "QQ "+contact.qq,
    contact.qrKey && "微信二维码 https://musetoken.store/api/support-qr?key="+contact.qrKey].filter(Boolean).join("　") : undefined;
}

type VibePayOrderRow = {
  orderId: string;
  outProductId: string;
  externalBuyerId: string;
  decision: string;
  purchaseUrl: string | null;
  purchaseQrCode: string | null;
  lastCheckedAt: number;
  confirmedAt: number | null;
};

async function readVibePayOrder(env: Env, orderId: string): Promise<VibePayOrderRow | null> {
  return await env.DB.prepare(
    "SELECT orderId,outProductId,externalBuyerId,decision,purchaseUrl,purchaseQrCode,lastCheckedAt,confirmedAt FROM order_vibe_pay WHERE orderId=?",
  ).bind(orderId).first<VibePayOrderRow>() ?? null;
}

async function checkoutPrice(db: Env["DB"], key: string) {
  return db.prepare(`SELECT priceCents, priceCents AS promo FROM product_promotions
      WHERE productKey=? AND endsAt>? AND priceCents IS NOT NULL
    UNION ALL SELECT priceCents,NULL FROM product_price_overrides WHERE productKey=?
    LIMIT 1`).bind(key,Date.now(),key).first<{priceCents:number;promo:number|null}>();
}

// Keep the old payment identifiers only on historical receipts. Neither standard
// signup nor the free holiday gift should trigger a price lookup or a cashier.
function paidProducts(env: Env) {
  const products = vibePayProductsMap(env);
  delete products[christmasPartnerGift.paymentKey];
  if (christmasPartnerGift.priceCents === 0) delete products[christmasPartnerGift.planId];
  return products;
}

async function effectiveVibePayUnitPriceCents(env: Env, productKey: string): Promise<number | null> {
  const override = await checkoutPrice(env.DB,productKey);
  if (override) return override.priceCents;
  if (productKey === "museWarranty") return accountPriceCents;
  const membership = [...partnerMemberships, ...partnerUpgradePlans].find(plan => plan.id === productKey);
  if (membership) return membership.priceCents;
  if (productKey === museOld.id) return museOld.priceCents;
  if (productKey === muse310.id) return muse310.priceCents;
  const tokenPrice = tokenPlans.find(plan => `token:${plan.label}` === productKey)?.amountCents;
  if (tokenPrice !== undefined) return tokenPrice;
  if (productKey === codexPhone.id) return codexPhone.priceCents;
  if (productKey === geminiPro.id) return (await getGeminiOffer(env.DB, Date.now())).earlyRemaining > 0 ? geminiPro.earlyPriceCents : geminiPro.regularPriceCents;
  if (productKey === "geminiPro3mEarly") return geminiPro.earlyPriceCents;
  if (productKey === "geminiPro3mRegular") return geminiPro.regularPriceCents;
  if (Object.hasOwn(GPT_SUPPLIER_PRODUCTS, productKey)) {
    return GPT_SUPPLIER_PRODUCTS[productKey as keyof typeof GPT_SUPPLIER_PRODUCTS].priceCents;
  }
  return null;
}

const vibeChargeCache = new Map<string, { charge: VibePayChargeInfo; expiresAt: number }>();

async function queryVibePayProductEntry(env: Env, productKey: string, outProductId: string, timeoutMs = 12000) {
  const effectiveUnitPriceCents = await effectiveVibePayUnitPriceCents(env, productKey);
  if (!vibePayConfigured(env)) {
    return {
      configured: false,
      enabled: false,
      outProductId,
      productKey,
      billingMode: null as string | null,
      priceCents: null as number | null,
      effectiveUnitPriceCents,
    };
  }
  const cacheKey = `${env.VIBE_PAY_APP_ID?.trim() || ""}:${outProductId}`;
  const cached = vibeChargeCache.get(cacheKey);
  try {
    const charge = cached && cached.expiresAt > Date.now()
      ? cached.charge
      : await queryVibePayCharge(env, outProductId, timeoutMs);
    if (!cached || cached.expiresAt <= Date.now()) {
      vibeChargeCache.set(cacheKey, { charge, expiresAt: Date.now() + 60_000 });
    }
    const enabled = effectiveUnitPriceCents !== null && isVibePayChargeReadyForAmount(charge, effectiveUnitPriceCents);
    const matchedOption = charge.chargingOptions.find(opt => opt.priceCents === effectiveUnitPriceCents) ?? charge.chargingOptions[0];
    return {
      configured: true,
      enabled,
      outProductId: charge.outProductId,
      productKey,
      billingMode: charge.billingMode,
      priceCents: matchedOption?.priceCents ?? null,
      effectiveUnitPriceCents,
    };
  } catch (error) {
    console.error(
      "vibe_pay_charge_query_failed",
      productKey,
      error instanceof VibePayError
        ? `${error.code}:${error.subCode || ""}:${error.message.slice(0, 120)}`
        : `${error instanceof Error ? `${error.name}:${error.message.slice(0, 120)}` : "UNKNOWN"}`,
    );
    return {
      configured: true,
      enabled: false,
      outProductId,
      productKey,
      billingMode: null as string | null,
      priceCents: null as number | null,
      effectiveUnitPriceCents,
    };
  }
}

async function finishMembership(env: Env, id: string, ctx?: ExecutionContextLike) {
  try { await activateMembership(env.DB,id,agentMail(env,"partner-invite:"+id),ctx); }
  catch {
    await env.DB.prepare("UPDATE orders SET stockIssue=1,updatedAt=? WHERE id=? AND status='processing' AND product='partner'").bind(Date.now(),id).run();
    console.error("partner_activation_failed");
  }
}

async function finishStandardPartnerBonus(env: Env, order: Pick<Row,"id"|"product"|"amountCents"|"quantity"|"target"|"contactEmail"|"paidAt"|"status">, ctx?: ExecutionContextLike) {
  try {
    if (await queueStandardBonus(env.DB,order)) {
      const task = deliverBonusInvitations(env,order.id).catch(()=>console.error("partner_bonus_delivery_deferred"));
      if (ctx) ctx.waitUntil(task); else await task;
    }
  } catch { console.error("partner_bonus_failed"); }
}

async function syncVibePayOrder(
  env: Env,
  row: Row,
  syncTelegram?: () => void,
  force = false,
  ctx?: ExecutionContextLike,
): Promise<{ row: Row; confirmed: boolean; checked: boolean; error?: string }> {
  if (!vibePayConfigured(env)) return { row, confirmed: false, checked: false };
  if (row.paidAt !== null || !["pending", "reported", "expired"].includes(row.status)) {
    return { row, confirmed: false, checked: false };
  }
  const vp = await readVibePayOrder(env, row.id);
  if (!vp || vp.confirmedAt !== null) return { row, confirmed: false, checked: false };
  const now = Date.now();
  if (!force && now - vp.lastCheckedAt < (row.product==="partner" ? 300 : 3500)) {
    return { row, confirmed: false, checked: false };
  }
  try {
    const result = await consultVibePayPurchase(env, {
      outProductId: vp.outProductId,
      externalBuyerId: vp.externalBuyerId,
    }, 8000);
    const checkedAt = Date.now();
    if (result.decision === "ALLOW") {
      const reference = `vibepay:${row.id}`;
      const [orderUpdate] = await env.DB.batch([
        env.DB.prepare("UPDATE orders SET status='processing',paidAt=?,reference=?,updatedAt=? WHERE id=? AND status IN ('pending','reported','expired') AND paidAt IS NULL")
          .bind(checkedAt, reference, checkedAt, row.id),
        env.DB.prepare("INSERT INTO audit(orderId,action,createdAt) SELECT ?,'vibe_pay_confirm',? WHERE changes()=1")
          .bind(row.id, checkedAt),
        env.DB.prepare("UPDATE order_vibe_pay SET decision='ALLOW',confirmedAt=COALESCE(confirmedAt,?),lastCheckedAt=?,updatedAt=? WHERE orderId=?")
          .bind(checkedAt, checkedAt, checkedAt, row.id),
        ...(row.supplierPlan==="vietnamPlus30" ? [reservePlus(env,row.id)] : []),
      ]);
      if (orderUpdate.meta.changes && row.product === "partner") await finishMembership(env,row.id,ctx);
      if (orderUpdate.meta.changes && row.product !== "partner" && row.amountCents > 10000) {
        const confirmed = await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(row.id).first<Row>();
        if (confirmed) {
          const bonus = finishStandardPartnerBonus(env,confirmed,ctx);
          if (ctx) ctx.waitUntil(bonus); else await bonus;
        }
      }
      const updated = await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(row.id).first<Row>();
      if (orderUpdate.meta.changes) {
        let targetRow = updated ?? row;
        // The payment decision is now authoritative. Let local stock orders
        // deliver in the background so the buyer's lookup stays responsive.
        // autoDeliverVibePayInventory never purchases from a supplier and
        // deliberately skips the GPT Plus half-price qualification inventory.
        if (targetRow.product !== "partner") {
          const autoDelivery = autoDeliverVibePayInventory(env, targetRow, ctx);
          if (ctx) ctx.waitUntil(autoDelivery);
          else if (await autoDelivery) {
            targetRow = await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(row.id).first<Row>() ?? targetRow;
          }
        }
        if (row.product==="partner") {
          const upgraded=partnerUpgradePlans.some(p=>p.id===row.supplierPlan);
          const event=targetRow.status!=="complete" ? "processing" : upgraded ? "upgraded" :
            row.supplierPlan?.startsWith("api-") ? "onboarding" : "activated";
          await publishPartner(env,event,ctx);
        }
        const background: ExecutionContextLike = ctx ?? { waitUntil: () => {} };
        await Promise.all([
          queueOrderEmail(env, targetRow, "reported", background),
          queueOrderPush(env, targetRow, "reported", background),
        ]);
        syncTelegram?.();
        return { row: targetRow, confirmed: true, checked: true };
      }
      return { row: updated ?? row, confirmed: false, checked: true };
    }
    // Keep the initial cashier URL and QR code pinned for this order so polling never causes the QR to jump or rotate.
    await env.DB.prepare(
      "UPDATE order_vibe_pay SET decision=?,purchaseUrl=COALESCE(purchaseUrl,?),purchaseQrCode=COALESCE(purchaseQrCode,?),lastCheckedAt=?,updatedAt=? WHERE orderId=? AND confirmedAt IS NULL",
    ).bind(result.decision, result.purchaseUrl, result.purchaseQrCode, checkedAt, checkedAt, row.id).run();
    // A parallel return from Alipay may have confirmed while this request was in flight.
    const current = await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(row.id).first<Row>();
    return { row: current ?? row, confirmed: false, checked: true };
  } catch (error) {
    const failedAt = Date.now();
    await env.DB.prepare("UPDATE order_vibe_pay SET lastCheckedAt=?,updatedAt=? WHERE orderId=? AND confirmedAt IS NULL")
      .bind(failedAt, failedAt, row.id).run().catch(() => {});
    const code = error instanceof VibePayError ? error.code : "VIBE_PAY_ERROR";
    console.error("vibe_pay_consult_failed", code);
    const current = await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(row.id).first<Row>();
    if (current?.paidAt) return {row:current, confirmed:true, checked:true};
    return { row: current ?? row, confirmed: false, checked: false, error: code };
  }
}

async function syncPendingVibePayOrders(env: Env,ctx?:ExecutionContextLike): Promise<boolean> {
  if (!vibePayConfigured(env)) return false;
  const cutoff = Date.now() - 2 * 3600_000;
  const rows = await env.DB.prepare(`SELECT o.* FROM orders o
    JOIN order_vibe_pay vp ON vp.orderId=o.id
    WHERE vp.confirmedAt IS NULL AND vp.createdAt>=?
      AND o.paidAt IS NULL
      AND o.status IN ('pending','reported','expired')
    ORDER BY (o.status IN ('pending','reported')) DESC, vp.lastCheckedAt ASC LIMIT 10`).bind(cutoff).all<Row>();
  let anyConfirmed = false;
  // A slow gateway request for one buyer must not block the other orders.
  for (let i = 0; i < rows.results.length; i += 3) {
    const batch = await Promise.allSettled(rows.results.slice(i, i + 3).map(row =>
      syncVibePayOrder(env, row, undefined, true,ctx)
    ));
    if (batch.some(result => result.status === "fulfilled" && result.value.confirmed)) anyConfirmed = true;
  }
  const retries = await env.DB.prepare(`SELECT id,supplierPlan FROM orders WHERE product='partner' AND status='processing'
    AND paidAt IS NOT NULL ORDER BY updatedAt LIMIT 5`).all<{id:string;supplierPlan:string}>();
  for (const order of retries.results) {
    await finishMembership(env,order.id,ctx);
    if(await env.DB.prepare("SELECT 1 FROM orders WHERE id=? AND status='complete'").bind(order.id).first())
      await publishPartner(env,order.supplierPlan.startsWith("api-") ? "onboarding" : partnerUpgradePlans.some(p=>p.id===order.supplierPlan) ? "upgraded" : "activated",ctx);
  }
  return anyConfirmed;
}

async function publicOrder(env:Env, row: Row, token: string, checkFailed = false) {
  const status = row.status === "pending" && row.expiresAt <= Date.now() ? "expired" : row.status;
  const [support, vibePay, sent] = await Promise.all([
    row.product==="partner" ? null : orderSupport(env, row.id),
    readVibePayOrder(env, row.id),
    row.product!=="partner" && status === "complete" && row.paidAt !== null
      ? env.DB.prepare("SELECT text FROM delivery_history WHERE orderId=? AND state='sent' ORDER BY createdAt DESC, rowid DESC LIMIT 1")
          .bind(row.id).first<{ text: string }>()
      : Promise.resolve(null),
  ]);
  return { support, ...(sent ? { deliveryText: sent.text } : {}), id: row.id, token, code: row.code, product: row.product, title: row.title,
    ...(row.product === "partner" || row.supplierPlan === geminiPro.id || row.supplierPlan === codexPhone.id ? { planId: row.supplierPlan } : {}),
    ...(row.christmasGift ? { christmasGift: true } : {}),
    ...(row.partnerGift ? { partnerGift: true } : {}),
    amountCents: row.amountCents - (row.paymentTailCents ?? 0), quantity: row.quantity, feeCents: row.paymentTailCents ?? 0, method: row.method, status,
    createdAt: row.createdAt, expiresAt: row.expiresAt, reportedAt: row.reportedAt, stockIssue: row.stockIssue === 1,
    ...(row.product !== "muse-token" || isToken30(row) ? { email: row.target } : { inviteCode: row.target }),
    qrImageUrl: `/api/payment-qr/${row.method}`,
    ...(vibePay ? {
      vibePay: {
        outProductId: vibePay.outProductId,
        decision: vibePay.decision,
        ...(vibePay.purchaseUrl ? { purchaseUrl: vibePay.purchaseUrl } : {}),
        ...(vibePay.purchaseQrCode ? { purchaseQrCode: vibePay.purchaseQrCode } : {}),
        checkedAt: vibePay.lastCheckedAt,
        ...(checkFailed ? {checkFailed:true} : {}),
        confirmedAt: vibePay.confirmedAt,
      },
    } : {}),
    delivery: row.delivery ? JSON.parse(row.delivery) : undefined };
}
async function getOrder(env: Env, input: Record<string, unknown>) {
  const id = str(input.id, 64), token = str(input.token, 64);
  if (!id || !token) throw new HttpError(400, "请填写订单号和查询口令");
  const row = await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(id).first<Row>();
  if (!row || !same(row.tokenHash, await hash(token))) throw new HttpError(404, "订单不存在或查询口令不正确");
  return { row, token };
}
const unlistedGptPlans = new Set(["plusAccount", "plus15Day", "freeAccount", "halfPriceTopup", "halfPriceAccountOneMonth"]);

// Count each open order until its inventory is held by a fulfillment task.
const freeMuseStock = (tokenCard: boolean) => `(
  (SELECT COUNT(*) FROM current_inventory
  WHERE product=? AND orderId IS NULL AND batchOrderId IS NULL)
  - (SELECT COALESCE(SUM(quantity),0) FROM orders WHERE ${tokenCard ? "product='muse-token' AND title=?" : "supplierPlan=?"}
    AND (status='reported' OR (status='pending' AND expiresAt>?) OR
      (status='processing' AND NOT EXISTS (SELECT 1 FROM supplier_fulfillment WHERE orderId=orders.id))))
)`;
const newInventory = "owner:museWarranty";
const stockAlias = (product:string) => product===newInventory ? "muse-7day" : product;

function isToken30(row: Pick<Row,"product"|"title">) {
  return row.product === "muse-token" && row.title === token30Title;
}

const token30Available = freeMuseStock(true);
const token30Args = () => [cardProduct(token30Key), token30Title, Date.now()];
const oldInventory = "owner:" + museOld.id;

// An unpaid checkout holds capacity only until expiry. A reported payment awaits owner review.
const activeGift = "christmasGift=1 AND (paidAt IS NOT NULL OR status='reported' OR (status='pending' AND expiresAt>?))";
const giftSlot = `(SELECT COUNT(*) FROM orders WHERE ${activeGift} AND id<>?) < ?
  AND NOT EXISTS (SELECT 1 FROM orders WHERE ${activeGift} AND id<>? AND lower(target)=lower(?))`;

function slotArgs(now: number, id: string, email: string) {
  return [now, id, christmasGift.limit, now, id, email];
}

const activePartnerGift = "partnerGift=1 AND (paidAt IS NOT NULL OR status='reported' OR (status='pending' AND expiresAt>?))";
const partnerGiftSlot = `(SELECT COUNT(*) FROM orders WHERE ${activePartnerGift} AND id<>?) < ?
  AND NOT EXISTS (SELECT 1 FROM orders WHERE ${activePartnerGift} AND id<>? AND lower(target)=lower(?))`;
function partnerGiftSlotArgs(now: number, id: string, email: string) {
  return [now, id, christmasPartnerGift.limit, now, id, email];
}

async function giftAvailability(db: Env["DB"]) {
  const counts = await db.prepare(`SELECT COUNT(paidAt) AS paid, COUNT(*) AS active FROM orders WHERE ${activeGift}`)
    .bind(Date.now()).first<{paid: number; active: number}>();
  if (!counts) throw new HttpError(503, "暂时无法查询礼物名额");
  return {
    giftRemaining: Math.max(0, christmasGift.limit - counts.paid),
    giftBusy: counts.active >= christmasGift.limit && counts.paid < christmasGift.limit,
  };
}

async function createOrder(env: Env, request: Request, input: Record<string, unknown>, ctx: ExecutionContextLike,
  upgrade?: {agentId:string; plan:typeof partnerUpgradePlans[number]}) {
  const requestId = str(input.requestId, 64);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) throw new HttpError(400, "请重新提交订单");
  if (input.product !== "partner" && input.acceptedTerms !== true) throw new HttpError(400, "请先同意购买须知");
  if (input.method !== "wechat" && input.method !== "alipay") throw new HttpError(400, "请选择支付方式");
  const quantity = input.quantity === undefined ? 1 : input.quantity;
  if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1 || quantity > maxOrderQuantity) {
    throw new HttpError(400, `购买数量须为 1 至 ${maxOrderQuantity} 份`);
  }
  const gift = input.christmasGift === true;
  if (gift && (input.product !== "gpt" || input.planId !== christmasGift.planId || quantity !== 1 ||
    input.expectedUnitPriceCents !== christmasGift.priceCents)) {
    throw new HttpError(400, "圣诞优惠仅限一份 ChatGPT Plus 成品账号，请重新打开礼物。");
  }
  // A cached page may still send the retired paid offer. Never start a cashier for it.
  if (input.partnerGift === true || (input.product === "partner" && input.planId === christmasPartnerGift.planId && christmasPartnerGift.priceCents === 0)) {
    throw new HttpError(400, "标准合伙人现已免费，请刷新后验证邮箱开通，无需付款。");
  }
  const gemini = input.product === "gpt" && input.planId === geminiPro.id;
  let title: string, amount: number, target: string;
  let apiPlan: typeof partnerMemberships[number] | undefined;
  const upgradePlan = upgrade?.plan;
  let profile: { applicant:string; channel:string; intro:string } | undefined;
  let custom: {id:string;title:string;priceCents:number;goodsNo:string;instructions:string;active:number}|null=null;
  if (input.product === "gpt" && typeof input.planId === "string" && input.planId.startsWith("custom:")) { custom=await env.DB.prepare("SELECT id,title,priceCents,goodsNo,instructions,active FROM custom_products WHERE id=?").bind(input.planId.slice(7)).first(); if (!custom || !custom.active) { const prior=await env.DB.prepare("SELECT * FROM orders WHERE requestHash=? AND supplierPlan=?").bind(await hash(requestId),input.planId).first<Row>(); if (!prior) throw new HttpError(400,"商品已下架或不存在"); custom={id:input.planId.slice(7),title:prior.title,priceCents:(prior.amountCents - (prior.paymentTailCents ?? 0))/prior.quantity,goodsNo:prior.customGoodsNo || "",instructions:prior.customInstructions || "",active:0}; } }
  if (input.product === "muse" && (input.planId === muse310.id || input.planId === museOld.id)) {
    const plan = input.planId === museOld.id ? museOld : muse310;
    title = plan.title;
    amount = plan.priceCents;
    target = str(input.email, 254);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) throw new HttpError(400, "请填写有效邮箱");
  } else if (input.product === "muse") { if (input.planId !== undefined && !["basic", "warranty"].includes(String(input.planId))) throw new HttpError(400, "商品规格无效"); const basic = input.planId === "basic"; title = basic ? `${accountTitle} · 无七天质保` : input.planId === "warranty" ? `${accountTitle} · 7 天质保` : accountTitle; amount = basic ? 1400 : accountPriceCents; target = str(input.email, 254); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) throw new HttpError(400, "请填写有效邮箱"); }
  else if (input.product === "gpt" && input.planId === codexPhone.id) {
    title = codexPhone.title;
    amount = codexPhone.priceCents;
    target = str(input.email, 254);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) throw new HttpError(400, "请填写有效邮箱");
  }
  else if (gemini) {
    title = geminiPro.title;
    amount = input.expectedUnitPriceCents === geminiPro.regularPriceCents ? geminiPro.regularPriceCents : geminiPro.earlyPriceCents;
    target = str(input.email, 254);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) throw new HttpError(400, "请填写有效邮箱");
  }
  else if (input.product === "gpt") { if (typeof input.planId !== "string" || (!custom && !Object.hasOwn(GPT_SUPPLIER_PRODUCTS, input.planId))) throw new HttpError(400, "商品不存在"); const plan = custom || GPT_SUPPLIER_PRODUCTS[input.planId as keyof typeof GPT_SUPPLIER_PRODUCTS]; title = plan.title; amount = plan.priceCents; target = str(input.email, 254); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) throw new HttpError(400, "请填写有效邮箱"); }
  else if (input.product === "muse-token") {
    const plan = [...tokenPlans, ...retiredTokenPlans].find(p => p.id === input.planId);
    if (!plan) throw new HttpError(400, "充值档次无效");
    amount = plan.amountCents;
    title = `Muse Token · ${plan.label}`;
    if (plan.id === token30.id) {
      target = str(input.email,254);
      if (!target) throw new HttpError(400, "请填写接收兑换码的邮箱");
    } else {
      target = str(input.inviteCode);
      if (!target) throw new HttpError(400, "账号邀请码为必填项");
    }
  }
  else if (input.product === "partner" && upgradePlan) {
    target = address(input.email);
    title = upgradePlan.title + " · 永久有效";
    amount = upgradePlan.priceCents;
  }
  else if (input.product === "partner") {
    const plan = partnerMemberships.find(item => item.id === input.planId);
    if (!plan || !plan.priceCents || quantity !== 1 || input.method !== "alipay" || input.expectedUnitPriceCents !== plan.priceCents)
      throw new HttpError(400, "请重新确认合伙人等级和金额，每个邮箱限购一份，仅支持支付宝。");
    const applicant = str(input.applicant,60), channel = str(input.channel,12), intro = str(input.intro,120);
    if (plan.id.startsWith("api-")) apiPlan = plan;
    const channels = apiPlan ? ["独立网站","移动应用","正在搭建"] : ["社群","内容平台","个人网站"];
    if (!applicant || !intro || /[\r\n\0]/.test(applicant + intro) || !channels.includes(channel))
      throw new HttpError(400,apiPlan ? "请补全称呼、店铺类型和店铺名称或网址。" : "请补全称呼、推广渠道和渠道名称或简介。");
    profile = {applicant,channel,intro};
    target = address(input.email);
    title = plan.label + " · 永久有效";
    amount = plan.priceCents;
  }
  else throw new HttpError(400, "商品不存在");
  const supplierPlan = input.product === "gpt" || input.product === "partner" ? String(input.planId) : input.product === "muse" ? (input.planId === museOld.id || input.planId === muse310.id ? input.planId : "museWarranty") : null;
  const key = supplyKey(supplierPlan, title);
  const priceOverride = await checkoutPrice(env.DB,key);
  if (input.product === "partner" && priceOverride) throw new HttpError(409,"合伙人定价异常，请联系店主");
  const catalogAmount = priceOverride?.priceCents ?? amount;
  const unitAmount = gift ? christmasGift.priceCents : catalogAmount;
  amount = unitAmount * quantity;
  const contactEmail = input.product === "muse-token" && input.email ? str(input.email, 254) : "";
  const deliveryAddress = input.product === "muse-token" ? contactEmail : target;
  if (deliveryAddress && !validDeliveryAddress(deliveryAddress)) throw new HttpError(400, "收件邮箱格式有误，请检查 @ 后的域名和小数点。");
  const requestHash = await hash(requestId), token = await hash(`order-lookup:${requestId}`);
  const inputHash = upgrade ? await hash(JSON.stringify([upgrade.agentId,upgrade.plan.id,amount,target])) : profile ? await hash(JSON.stringify([input.product,title,amount,target,input.method,profile]))
    : await hash(JSON.stringify(contactEmail ? [input.product, title, amount, target, input.method, contactEmail] : [input.product, title, amount, target, input.method]));
  const legacyInputHash = input.product === "muse" ? await hash(JSON.stringify([input.product, "Muse AI · 成品账号", amount, target, input.method])) : "";
  const matchesInput = async (row: Row) => {
    if (row.quantity !== quantity || Boolean(row.christmasGift) !== gift || row.partnerGift) return false;
    const originalAmount = row.amountCents - (row.paymentTailCents ?? 0);
    if ((row.supplierPlan === museOld.id) !== (input.product === "muse" && input.planId === museOld.id)) return false;
    if (profile || upgrade) return row.inputHash === inputHash;
    if (row.inputHash === inputHash || row.inputHash === legacyInputHash) return true;
    if (custom && row.supplierPlan === input.planId) { const original=await hash(JSON.stringify([input.product,row.title,originalAmount,target,input.method])); if (row.inputHash===original) return true; }
    const originalTitle = input.product === "muse" && row.supplierPlan === "museWarranty" && (input.planId === "warranty" || input.planId === undefined)
      ? row.title : input.product === "gpt" && (input.planId === "vietnamPlus30" || input.planId === gmailAccount.id) && row.supplierPlan === input.planId ? row.title : title;
    const original = await hash(JSON.stringify(contactEmail ? [input.product, originalTitle, originalAmount, target, input.method, contactEmail] : [input.product, originalTitle, originalAmount, target, input.method]));
    const legacy = input.product === "muse" ? await hash(JSON.stringify([input.product, "Muse AI · 成品账号", originalAmount, target, input.method])) : "";
    const oldTopup = input.product === "gpt" && input.planId === "philippinesTopup" ? await hash(JSON.stringify([input.product, "GPT · 菲律宾正价代充", originalAmount, target, input.method])) : "";
    return row.inputHash === original || row.inputHash === legacy || row.inputHash === oldTopup;
  };
  const existing = await env.DB.prepare("SELECT * FROM orders WHERE requestHash=?").bind(requestHash).first<Row>();
  if (existing) { if (!await matchesInput(existing)) throw new HttpError(409, "订单内容已改变，请重新下单"); await queueOrderEmail(env, existing, "created", ctx); return json(await publicOrder(env, existing, token)); }
  if (input.product === "muse-token" && input.planId === "300" && !contactEmail) throw new HttpError(400, "请填写接收兑换卡的邮箱");
  if (input.product === "gpt" && typeof input.planId === "string" && unlistedGptPlans.has(input.planId)) throw new HttpError(410, "该商品已下架，请重新选择商品。");
  if (input.product === "muse-token" && retiredTokenPlans.some(plan => plan.id === input.planId)) {
    throw new HttpError(410, "该充值档位已下架，请重新选择。");
  }
  if (input.product === "muse" && input.planId === "basic") throw new HttpError(410, "该规格已下架，请选择封号质保款。");
  if (gift && catalogAmount <= unitAmount) throw new HttpError(409, "当前商品价格更优惠或相同，请按店内价格下单。");
  if (input.expectedUnitPriceCents !== undefined && input.expectedUnitPriceCents !== unitAmount)
    throw new HttpError(409,"商品价格已更新，请重新选择商品。");
  if (input.verifyReferral === true && input.product !== "partner") {
    const code = str(input.referralCode, 32);
    if (!/^[a-f0-9]{32}$/.test(code) || !await env.DB.prepare("SELECT 1 FROM active_agent_links WHERE referralCode=?").bind(code).first())
      throw new HttpError(409,"推广链接暂时无法验证，请检查网络后重试。");
  }
  const supply=await env.DB.prepare("SELECT unitCents,upstream,fixedCost FROM product_supply WHERE productKey=?").bind(key).first<Supply>();
  const supplierProvider = ((supplierPlan!=="museWarranty" || upstreamOn(key,supply)) && leadxusProduct(supplierPlan)) || (input.product === "muse-token" && input.planId === "300") ? "leadxus" : null;
  await limit(env, request, "create", 20, 3600);
  await expire(env);
  const now = Date.now(), id = `M${crypto.randomUUID().replaceAll("-", "")}`;
  let vibePaySession: {
    outProductId: string;
    externalBuyerId: string;
    decision: string;
    purchaseUrl: string | null;
    purchaseQrCode: string | null;
  } | null = null;
  // The ordinary Plus payment link is priced independently. Gifts use the unique four-digit payment remark.
  const paymentProductKey = key === geminiPro.id ? geminiPaymentKey(unitAmount) : key;
  const mappedOutProductId = paymentProductKey && !gift ? vibePayOutProductIdForKey(env, paymentProductKey) : null;
  // Recheck the current tier and competing orders inside the serialized order insert.
  const availability = upgrade ? `EXISTS (
    SELECT 1 FROM paid_partners p JOIN active_agent_links a ON a.id=p.agentId
    JOIN agent_email e ON e.agentId=a.id JOIN agent_credentials c ON c.agentId=a.id AND c.salt=e.salt
    WHERE a.id=? AND a.isPartner=1 AND a.partnerId IS NULL AND p.tier=? AND p.rateBps<? AND e.email=? AND e.verified=1
  ) AND NOT EXISTS (
    SELECT 1 FROM partner_upgrades u JOIN orders o ON o.id=u.orderId
    WHERE u.agentId=? AND (o.status IN ('reported','processing') OR (o.status='pending' AND o.expiresAt>?))
  )` : apiPlan ? apiMembershipAvailable : membershipAvailable;
  const partnerArgs = upgrade ? [upgrade.agentId,upgrade.plan.fromTier,upgrade.plan.shareBps,target,upgrade.agentId,now] : apiPlan ? [target,now] : [target, target, target, now];
  const partnerBusy = upgradePlan ? "档位已变更或已有升级订单，请刷新工作台查看。" : apiPlan ? "该邮箱已有 API 合伙人资格或待支付订单，请先查单或联系店主。" : "该邮箱已开通或有待付款订单。每个邮箱仅限首次开通一次，请在代理工作台升级或先查单。";
  if (input.product === "partner") {
    if (!await env.DB.prepare("SELECT 1 WHERE " + availability).bind(...partnerArgs).first())
      throw new HttpError(409,partnerBusy);
    if (!upgradePlan && !hasEmailConfig(env)) throw new HttpError(503,"开通邮件暂不可用，请稍后重试。");
    if (!mappedOutProductId || !(await queryVibePayProductEntry(env,paymentProductKey!,mappedOutProductId)).enabled)
      throw new HttpError(503,"合伙人支付暂不可用，请稍后重试。");
  }
  if (
    vibePayConfigured(env) &&
    input.method === "alipay" &&
    (input.product === "gpt" || input.product === "muse" || input.product === "muse-token" || input.product === "partner") &&
    mappedOutProductId &&
    quantity === 1
  ) {
    const reqUrl = new URL(request.url);
    const callbackOrigin = reqUrl.protocol === "https:" && reqUrl.hostname !== "api.musetoken.store" && !reqUrl.hostname.endsWith(".workers.dev")
      ? reqUrl.origin
      : "https://musetoken.store";
    // Preserve the compact lookup token within the 128-character callback limit.
    const callbackPath = profile ? "/partner/" : "/";
    const callbackUrl = upgrade ? callbackOrigin + "/agent/?view=agent-upgrade" : `${callbackOrigin}${callbackPath}#o=${encodeURIComponent(id)}&tb=${hexToBase64Url(token)}`;
    try {
      const consult = await consultVibePayPurchase(env, {
        outProductId: mappedOutProductId,
        externalBuyerId: id,
        callbackUrl,
      }, 10000);
      let ready = isVibePayConsultReadyForAmount(consult, amount);
      if (!ready && consult.decision === "PURCHASE_REQUIRED" && (consult.purchaseUrl || consult.purchaseQrCode) && (!consult.capabilityStatus || consult.capabilityStatus === "ENABLED") && !consult.chargingOptions.some(opt => opt.priceCents !== null)) {
        const entry = await queryVibePayProductEntry(env, paymentProductKey!, mappedOutProductId, 8000);
        ready = entry.enabled && entry.priceCents === amount;
      }
      if (ready) {
        vibePaySession = {
          outProductId: mappedOutProductId,
          externalBuyerId: id,
          decision: consult.decision,
          purchaseUrl: consult.purchaseUrl,
          purchaseQrCode: consult.purchaseQrCode,
        };
      }
    } catch (error) {
      // Fall back cleanly to static QR checkout if Vibe Pay is temporarily unavailable.
      console.error(
        "vibe_pay_init_fallback",
        error instanceof VibePayError
          ? `${error.code}:${error.subCode || ""}`
          : (error instanceof Error ? error.name : "UNKNOWN"),
      );
    }
  }
  if (input.product === "partner" && !vibePaySession)
    throw new HttpError(503,"暂未取得对应金额的支付宝付款入口，请稍后重试。");
  // Legacy clients show a remark prompt and never consented to a price adjustment.
  const exactPayment = !gift && !vibePaySession && input.paymentMode === "exact-cents";
  // Select and reserve in a single SQLite statement. Compare final totals across
  // all products, including recent completed/cancelled orders and overdue reports.
  const candidates = exactPayment
    ? "(SELECT column1 AS tail FROM (VALUES (0),(1),(2),(3),(4),(5),(6),(7),(8),(9)))"
    : "(SELECT 0 AS tail)";
  const available = vibePaySession
    ? "1=1 LIMIT 1"
    : `NOT EXISTS (SELECT 1 FROM orders o
    WHERE o.method=? AND o.amountCents=?+tail
    AND (o.createdAt>=? OR o.status IN ('pending','reported'))
    ${exactPayment ? "" : "AND o.paymentTailCents IS NOT NULL"})
    ORDER BY (tail=0),tail LIMIT 1`;
  const matchArgs = vibePaySession ? [] : [input.method, amount, now - 30 * 60000];
  for (let attempt = 0; attempt < 40; attempt++) {
    let code = (crypto.getRandomValues(new Uint32Array(1))[0] % 10000).toString().padStart(4, "0");
    if (attempt >= 35) {
      const free = await env.DB.prepare("WITH RECURSIVE numbers(n) AS (SELECT 0 UNION ALL SELECT n+1 FROM numbers WHERE n<9999) SELECT printf('%04d',n) AS code FROM numbers WHERE NOT EXISTS(SELECT 1 FROM orders WHERE code=printf('%04d',n)) LIMIT 1").first<{code: string}>();
      if (!free) throw new HttpError(503, "四位订单码已用完，请联系店主升级订单编号规则");
      code = free.code;
    }
    const referralCode = input.product === "partner" ? "" : str(input.referralCode,32);
    if (referralCode && !/^[a-f0-9]{32}$/.test(referralCode)) throw new HttpError(400,"推广码格式无效");
    const productKey = input.product === "muse" ? (supplierPlan === museOld.id || supplierPlan === muse310.id ? supplierPlan : "museAccount") : `${input.product}:${input.planId}`;
    const insert = "INSERT OR IGNORE INTO orders(id,requestHash,inputHash,tokenHash,code,product,title,amountCents,target,method,createdAt,expiresAt,updatedAt,supplierPlan,contactEmail,customGoodsNo,customInstructions,supplierProvider,quantity,paymentTailCents,christmasGift,partnerGift)";
    const placeholders = "?,?,?,?,?,?,?,?+tail,?,?,?,?,?,?,?,?,?,?,?," + (exactPayment ? "tail" : "NULL") + ",?,?";
    const values = [id, requestHash, inputHash, await hash(token), code, input.product, title, amount, target, input.method, now, now + 15 * 60000, now, supplierPlan, contactEmail || null, custom?.goodsNo || null, custom?.instructions || null, supplierProvider, quantity, gift ? 1 : null, null];
    // Check inside the insert so an already-open checkout cannot bypass a new hold.
    let saleOpen = `NOT EXISTS (SELECT 1 FROM product_sale_holds WHERE productKey=?)
      AND (SELECT priceCents FROM product_promotions WHERE productKey=? AND endsAt>?) IS ?`;
    const saleArgs = [key,key,Date.now(),priceOverride?.promo ?? null];
    if (input.product === "partner") {
      saleOpen += " AND " + availability;
      saleArgs.push(...partnerArgs);
    }
    if (key === token30Key) {
      saleOpen += ` AND ${token30Available}>=?`;
      saleArgs.push(...token30Args(),quantity);
    }
    if (gift) {
      // D1 serializes this conditional write. No separate reservation can outlive a failed order.
      saleOpen += ` AND ${giftSlot}
        AND COALESCE(?, (SELECT priceCents FROM product_price_overrides WHERE productKey=?), ?) > ?`;
      saleArgs.push(...slotArgs(Date.now(), id, target), priceOverride?.promo ?? null, key, GPT_SUPPLIER_PRODUCTS.vietnamPlus30.priceCents, unitAmount);
    }
    const orderInsert = gemini && !priceOverride
      ? env.DB.prepare(geminiOfferQuery + insert + " SELECT " + placeholders + " FROM gemini_offer CROSS JOIN " + candidates + " WHERE (places>=?)=? AND " + saleOpen + " AND " + available).bind(now, "", ...values, quantity, Number(amount === geminiPro.earlyPriceCents * quantity), ...saleArgs, ...matchArgs)
      : env.DB.prepare(insert + " SELECT " + placeholders + " FROM " + candidates + " WHERE " + saleOpen + " AND " + available).bind(...values, ...saleArgs, ...matchArgs);
    const provisional = supply?.unitCents;
    const [result] = await env.DB.batch([
      orderInsert,
      ...(upgrade ? [env.DB.prepare(`INSERT INTO partner_upgrades(orderId,agentId,fromTier,toTier)
        SELECT id,?,?,? FROM orders WHERE id=? AND requestHash=? AND changes()=1`)
        .bind(upgrade.agentId,upgrade.plan.fromTier,upgrade.plan.toTier,id,requestHash)] :
        profile && apiPlan ? [env.DB.prepare(`INSERT INTO api_membership_orders(orderId,tier,rateBps,applicant,channel,intro)
        SELECT id,supplierPlan,?,?,?,? FROM orders WHERE id=? AND requestHash=? AND changes()=1`)
        .bind(apiPlan.shareBps,profile.applicant,profile.channel,profile.intro,id,requestHash)] :
        profile ? [env.DB.prepare(`INSERT INTO partner_checkout_profiles(orderId,applicant,channel,intro)
        SELECT id,?,?,? FROM orders WHERE id=? AND requestHash=? AND changes()=1`)
        .bind(profile.applicant,profile.channel,profile.intro,id,requestHash)] : []),
      ...(referralCode ? [
        recordSelfOrder(env.DB,request,id,referralCode,input.product==="muse-token" ? contactEmail : target,now),
        env.DB.prepare(`INSERT INTO agent_order_attribution(orderId,agentId,productKey,commissionCents,ruleVersion,createdAt,rateBps,memberId,splitMode,splitValue)
          SELECT ?,a.payeeId,?,CASE WHEN COALESCE(m.rateBps,s.rateBps) IS NULL THEN COALESCE(r.amountCents,0) ELSE 0 END,
            COALESCE(m.createdAt,s.updatedAt,r.updatedAt,0),?,COALESCE(m.rateBps,s.rateBps),CASE WHEN a.partnerId IS NOT NULL THEN a.id END,t.mode,t.value
          FROM active_agent_links a LEFT JOIN paid_partners m ON m.agentId=a.payeeId LEFT JOIN agent_product_rates s ON s.agentId=a.payeeId AND s.productKey=?
          LEFT JOIN agent_commission_rules r ON r.productKey=?
          LEFT JOIN agent_team_rules t ON t.memberId=a.id AND t.productKey=?
          WHERE a.referralCode=? AND EXISTS (SELECT 1 FROM orders WHERE id=? AND requestHash=?)
            AND NOT EXISTS (SELECT 1 FROM agent_self_orders WHERE orderId=?)`)
            .bind(id,productKey,now,productKey,productKey,productKey,referralCode,id,requestHash,id),
      ] : []),
      // Snapshot only this new order. A duplicate request keeps its original cost (or lack of one).
      ...(provisional == null ? [] : [env.DB.prepare(`INSERT INTO order_procurement_cost(orderId,goodsNo,costCents,source,updatedAt)
        SELECT id,'',quantity*?,?,? FROM orders WHERE id=? AND requestHash=?`).bind(provisional,supply?.fixedCost ? "fixed" : "provisional",now,id,requestHash)]),
      ...(vibePaySession ? [env.DB.prepare(`INSERT OR IGNORE INTO order_vibe_pay
        (orderId,outProductId,externalBuyerId,decision,purchaseUrl,purchaseQrCode,lastCheckedAt,confirmedAt,createdAt,updatedAt)
        SELECT id,?,?,?,?,?,?,NULL,?,? FROM orders WHERE id=? AND requestHash=?`)
        .bind(vibePaySession.outProductId, vibePaySession.externalBuyerId, vibePaySession.decision, vibePaySession.purchaseUrl, vibePaySession.purchaseQrCode, now, now, now, id, requestHash)] : []),
    ]);
    const row = await env.DB.prepare("SELECT * FROM orders WHERE requestHash=?").bind(requestHash).first<Row>();
    if (row) {
      if (!await matchesInput(row)) throw new HttpError(409, "订单内容已改变，请重新下单");
      if (result.meta.changes && row.product==="partner") publishPartner(env,"created",ctx);
      if (result.meta.changes && input.trafficId) {
        ctx.waitUntil(linkCheckoutTraffic(env.DB,id,requestHash,input,now).catch(()=>console.error("order_traffic_unavailable")));
      }
      await Promise.all([
        queueOrderEmail(env,row,"created",ctx),
        result.meta.changes && queueOrderPush(env,row,"created",ctx),
        result.meta.changes && row.product!=="partner" && queueAgentPush(env,row,ctx),
      ]);
      return json(await publicOrder(env,row,token),result.meta.changes ? 201 : 200);
    }
    if (input.product === "partner" && !await env.DB.prepare("SELECT 1 WHERE " + availability).bind(...partnerArgs).first())
      throw new HttpError(409,partnerBusy);
    const hold = (await saleHolds(env.DB))[key];
    if (hold) throw new HttpError(409,hold === "soldOut" ? "该商品已售罄" : "该商品暂停销售");
    if (key === token30Key && await freeToken30(env.DB) < quantity)
      throw new HttpError(409, "30 亿兑换码库存不足，请减少份数或稍后再试");

    if (gift) {
      const availability = await giftAvailability(env.DB);
      if (availability.giftRemaining === 0) throw new HttpError(409, christmasGift.soldOut);
      if (availability.giftBusy) throw new HttpError(409, "名额正在支付或核款中，请稍后重试。");
      const duplicate = await env.DB.prepare(`SELECT 1 FROM orders WHERE ${activeGift} AND lower(target)=lower(?)`)
        .bind(Date.now(),target).first();
      if (duplicate) throw new HttpError(409, "此邮箱已经下过圣诞特价单，请在订单中查看。");
      if (((await checkoutPrice(env.DB,key))?.priceCents ?? Infinity) <= unitAmount)
        throw new HttpError(409, "商品价格已更新，请重新打开礼物。");
    }
    if (gemini && !priceOverride) {
      const offer = await getGeminiOffer(env.DB, now);
      const currentUnitPrice = offer.earlyRemaining >= quantity ? geminiPro.earlyPriceCents : geminiPro.regularPriceCents;
      if (currentUnitPrice !== amount / quantity) throw new HttpError(409, "售价已更新，请返回商品页核对后重新下单");
    }
    if (((await checkoutPrice(env.DB,key))?.promo ?? null) !== (priceOverride?.promo ?? null))
      throw new HttpError(409,"优惠已变更，请返回商品页确认最新价格。");
    if (!await env.DB.prepare("SELECT 1 FROM orders WHERE code=?").bind(code).first())
      throw new HttpError(409, "当前同金额订单较多，请更换支付方式或稍后重试。");
  }
  throw new HttpError(503, "当前订单较多，请稍后再试或联系支持");
}
function cookie(request: Request) { return request.headers.get("Cookie")?.match(/(?:^|;\s*)muse_admin=([a-f0-9]{64})(?:;|$)/)?.[1] || ""; }
function adminSession(request: Request) { return cookie(request) || request.headers.get("Authorization")?.match(/^Bearer ([a-f0-9]{64})$/)?.[1] || ""; }
function cookieHeader(request: Request, value: string, age: number) { const secure = new URL(request.url).protocol === "https:"; return `muse_admin=${value}; HttpOnly; SameSite=Lax; Path=/api/admin; Max-Age=${age}${secure ? "; Secure" : ""}`; }
async function requireAdmin(env: Env, request: Request) {
  const session = adminSession(request);
  if (!session) throw new HttpError(401,"请登录工作台");
  const identity=await env.DB.prepare(`SELECT sessions.telegramChatId,d.owner,d.method,f.owner AS enrolled FROM sessions
    LEFT JOIN admin_devices d ON d.sessionHash=sessions.hash
    LEFT JOIN admin_factors f ON f.owner=d.owner
    WHERE hash=? AND expiresAt>?
    AND (telegramChatId IS NULL OR EXISTS (SELECT 1 FROM telegram_delivery_partners WHERE chatId=telegramChatId AND role='admin'))`)
    .bind(await hash(session), Date.now()).first<{telegramChatId:string|null;owner:string|null;method:string;enrolled:string|null}>();
  if (!identity || (identity.owner && (!await authorizedOwner(env,identity.owner) ||
    (identity.enrolled && identity.method==="sms")))) throw new HttpError(401, "请登录工作台");
  return !identity.telegramChatId || identity.telegramChatId===env.TELEGRAM_OWNER_CHAT_ID;
}

async function telegramAdminLogin(env: Env, request: Request) {
  if (request.headers.get("Origin") !== new URL(request.url).origin) throw new HttpError(403, "请求来源无效");
  await limit(env, request, "telegram-login", 15, 120);
  const invite = await consumeTelegramAdminTicket(env.DB, (await body(request)).ticket);
  if (!invite) throw new HttpError(401, "登录链接已失效，请回到 Bot 重新打开");
  const session = await hash(crypto.randomUUID() + crypto.randomUUID());
  if (await env.DB.prepare("SELECT 1 FROM admin_factors LIMIT 1").first()) return json({destination:invite.destination});
  const sessionHash = await hash(session);
  const inserted = await env.DB.prepare(`INSERT INTO sessions(hash,expiresAt,telegramChatId)
    SELECT ?,?,chatId FROM telegram_delivery_partners WHERE chatId=? AND role='admin'`)
    .bind(sessionHash, Date.now() + 8 * 3600000, invite.chatId).run();
  if (!inserted.meta.changes) throw new HttpError(401, "工作台权限已撤销");
  return json({ destination: invite.destination }, 200, { "Set-Cookie": cookieHeader(request, session, 28800) });
}
function activeGptProducts() {
  return Object.entries(GPT_SUPPLIER_PRODUCTS).filter(([key]) => key !== "halfPriceAccount" && !unlistedGptPlans.has(key));
}

const museWarrantyTitle = `${accountTitle} · 7 天封号质保`;

async function rateTargets(db: Env["DB"], input: Record<string, unknown>, allowBulk: boolean) {
  const products = await agentProducts(db);
  const keys = input.productKeys;
  if (keys === undefined) {
    const product = products.find(p => p.productKey === input.productKey);
    if (!product) throw new HttpError(400,"请指定有效商品");
    return [product];
  }
  if (!allowBulk || input.productKey !== undefined || !Array.isArray(keys) || !keys.length)
    throw new HttpError(400,"仅支持批量设置百分比");
  if (keys.length !== products.length || !products.every(p => keys.includes(p.productKey)))
    throw new HttpError(409,"商品列表已变化，请刷新后重新设置");
  return products;
}

// Real inventory and purchase totals can supersede the estimate, never a manual or actual cost.
const replaceProvisional = ` ON CONFLICT(orderId) DO UPDATE SET
  goodsNo=excluded.goodsNo,supplierName=excluded.supplierName,updatedAt=excluded.updatedAt,
  costCents=COALESCE(excluded.costCents,order_procurement_cost.costCents),
  source=CASE WHEN excluded.costCents IS NULL THEN 'provisional' ELSE excluded.source END
  WHERE order_procurement_cost.source='provisional'`;

type Supply = {productKey:string; upstream:number|null; unitCents:number|null; fixedCost:number};
async function supplyMap(env:Env) {
  const rows=await env.DB.prepare("SELECT productKey,upstream,unitCents,fixedCost FROM product_supply").all<Supply>();
  return new Map(rows.results.map(row=>[row.productKey,row]));
}
async function freeToken30(db: Env["DB"]) {
  return (await db.prepare(`SELECT ${token30Available} AS available`).bind(...token30Args()).first<number>("available")) ?? 0;
}

async function saleHolds(db: Env["DB"], checkStock = false):Promise<Partial<Record<string,"soldOut"|"paused">>> {
  const rows = await db.prepare("SELECT productKey,state FROM product_sale_holds")
    .all<{productKey:string;state:"soldOut"|"paused"}>();
  const holds = Object.fromEntries(rows.results.map(row => [row.productKey,row.state]));
  if (checkStock && !holds[token30Key] && await freeToken30(db) < 1) holds[token30Key] = "soldOut";
  return holds;
}
async function priceOverrideMap(db: Env["DB"]) {
  const rows = await db.prepare("SELECT productKey,priceCents FROM product_price_overrides")
    .all<{productKey:string;priceCents:number}>();
  return new Map(rows.results.map(row => [row.productKey, row.priceCents]));
}
function supplyKey(plan:string|null, title:string) {
  return plan ?? "token:"+title.replace(/^Muse Token · /,"");
}
function agentSupplyKey(key:string,name:string) {
  return key==="museAccount" ? "museWarranty" : key.startsWith("muse-token:") ? supplyKey(null,name) : key.replace(/^gpt:/,"");
}
function hasUpstream(key:string) {
  return key===token300Key || !!leadxusProduct(key) || key==="philippinesTopup";
}
function upstreamOn(key:string, rule?:Supply|null) {
  return rule?.upstream!=null ? rule.upstream===1 : key!=="museWarranty";
}
async function requireUpstream(env:Env, key:string) {
  const rule=await env.DB.prepare("SELECT upstream FROM product_supply WHERE productKey=?").bind(key).first<Supply>();
  if (!upstreamOn(key,rule)) throw new HttpError(409,"该商品已关闭上游，请补充本店库存或手动交付。");
}
function unitCost(value:unknown) {
  if (value==null) return null;
  if (typeof value!=="number" || !Number.isSafeInteger(value) || value<0 || value>100000000) throw new HttpError(400,"请填写有效的单份成本");
  return value;
}

async function activePromotions(db: Env["DB"]) {
  const rows = await db.prepare("SELECT productKey,label,endsAt,priceCents FROM product_promotions WHERE endsAt>?")
    .bind(Date.now()).all<{productKey:string;label:string;endsAt:number;priceCents:number|null}>();
  return Object.fromEntries(rows.results.map(({productKey,label,endsAt,priceCents}) => [productKey,{label,endsAt,...(priceCents == null ? {} : {priceCents})}]));
}

async function displayOrder(db: Env["DB"]) {
  const rows = await db.prepare("SELECT section,orderedKeys FROM catalog_display_order").all<{section:string;orderedKeys:string}>();
  return Object.fromEntries(rows.results.map(row => [row.section, JSON.parse(row.orderedKeys) as string[]]));
}

async function agentProducts(db: Env["DB"], includePromotions = true) {
  const custom = await db.prepare("SELECT id,title,priceCents,category FROM custom_products WHERE active=1 ORDER BY createdAt DESC")
    .all<{id:string;title:string;priceCents:number;category:string}>();
  const offer = await getGeminiOffer(db, Date.now());
  const overrides = await priceOverrideMap(db);
  if (includePromotions) {
    for (const [key,offer] of Object.entries(await activePromotions(db))) {
      if (offer.priceCents != null) overrides.set(key,offer.priceCents);
    }
  }
  const holds=await saleHolds(db,true);
  const priceFor = (key: string, fallback: number) => overrides.get(key) ?? fallback;
  return [
    { productKey: "museAccount", name: museWarrantyTitle, details: newAccountDetails, priceCents: priceFor("museWarranty", accountPriceCents), category: "Muse" },
    { productKey: museOld.id, name: museOld.title, details: museOld.details, priceCents: priceFor(museOld.id, museOld.priceCents), category: "Muse" },
    { productKey: muse310.id, name: muse310.title, priceCents: priceFor(muse310.id, muse310.priceCents), category: "Muse" },
    ...tokenPlans.map(plan => ({ productKey: `muse-token:${plan.id}`, name: `Muse Token · ${plan.label}`, priceCents: priceFor(`token:${plan.label}`, plan.amountCents), category: "Muse Token" })),
    ...activeGptProducts().map(([key,plan]) => ({
      productKey: `gpt:${key}`, name: plan.title, priceCents: priceFor(key, plan.priceCents),
      ...(key === gmailAccount.id ? { category: "Gmail", details: gmailAccount.details } : { category: "GPT" }),
    })),
    { productKey: "gpt:" + codexPhone.id, name: codexPhone.title, priceCents: priceFor(codexPhone.id, codexPhone.priceCents), category: "GPT 接码" },
    { productKey: "gpt:" + geminiPro.id, name: geminiPro.title, priceCents: priceFor(geminiPro.id, offer.earlyRemaining > 0 ? geminiPro.earlyPriceCents : geminiPro.regularPriceCents), category: "Gemini" },
    ...custom.results.map(p => ({ productKey: "gpt:custom:" + p.id, name: p.title, priceCents: priceFor("custom:"+p.id,p.priceCents), category: p.category || "其他商品" })),
  ].map(product=>{
    // Same manual state and key mapping as checkout, even for manual fulfillment.
    const key=agentSupplyKey(product.productKey,product.name);
    const stockStatus:StockStatus=holds[key] ?? "available";
    return {...product,stockStatus,available:stockStatus==="available"};
  });
}

// Supplier availability affects only the estimated cost, never the selling state.
async function agentQuoteCents(env:Env,key:string,policy:Supply|undefined) {
  if (key===museOld.id || key==="mailCom" || !upstreamOn(key,policy)) return;
  const credential=env.LEADXUS_RESELLER_API_KEY;
  if (!leadxusConfigured(credential)) return;
  const product=key===token300Key ? motherCard : await activeProduct(env,key);
  if (!product) return;
  try {
    const quote=await leadxusListing(credential,product.id);
    if (key===token300Key && !validMotherQuote(quote,1)) return;
    if (quote.available && !quote.outOfStock) return Math.round(quote.total*100);
  } catch { return undefined; }
}

// Same precedence as order attribution: membership, product rate, then fixed commission.
async function payeeCatalog(db:Env["DB"],payeeId:string) {
  const [products,membership,rates,rules]=await Promise.all([
    agentProducts(db),
    db.prepare("SELECT rateBps FROM paid_partners WHERE agentId=?").bind(payeeId).first<{rateBps:number}>(),
    db.prepare("SELECT productKey,rateBps FROM agent_product_rates WHERE agentId=?").bind(payeeId).all<{productKey:string;rateBps:number}>(),
    db.prepare("SELECT productKey,amountCents FROM agent_commission_rules").all<{productKey:string;amountCents:number}>(),
  ]);
  return products.map(p=>{
    const rate=membership ?? rates.results.find(r=>r.productKey===p.productKey);
    const rule=rules.results.find(r=>r.productKey===p.productKey);
    return {...p,rateBps:rate?.rateBps,commissionCents:rate ? null : rule?.amountCents ?? null};
  });
}

async function agentEstimates(env: Env, agent: {id:string;partnerId:string|null;isPartner:number}, includeStock:boolean) {
  // Legacy refresh remains stock-only for both team roles.
  if (agent.isPartner || agent.partnerId) {
    return (await agentProducts(env.DB)).map(({productKey,stockStatus})=>({productKey,stockStatus:includeStock?stockStatus:undefined}));
  }
  return estimatePools(env,await payeeCatalog(env.DB,agent.id),includeStock,true);
}

async function estimatePools(env:Env,products:Awaited<ReturnType<typeof payeeCatalog>>,includeStock:boolean,allowQuotes:boolean) {
  const policies=supplyMap(env);
  const history = env.DB.prepare(`WITH recent AS (
    SELECT CASE WHEN o.product='muse-token' THEN o.title ELSE o.supplierPlan END AS plan,
      ROUND(c.costCents*1.0/o.quantity) AS cents,
      ROW_NUMBER() OVER (PARTITION BY o.product,CASE WHEN o.product='muse-token' THEN o.title ELSE o.supplierPlan END
        ORDER BY o.completedAt DESC,o.id DESC) AS rn
    FROM order_procurement_cost c JOIN orders o ON o.id=c.orderId
    WHERE o.status='complete' AND c.source NOT IN ('provisional','fixed') AND c.costCents>=0 AND o.quantity>0
      -- The old paired delivery recorded the recharge card alone, without the account.
      AND (o.supplierPlan IS NOT 'muse310' OR c.source='manual')
      AND NOT EXISTS (SELECT 1 FROM commission_controls cc WHERE cc.orderId=o.id AND cc.state IN ('hold','refunded'))
  ) SELECT plan,cents FROM recent WHERE rn=1`).all<{plan:string;cents:number}>();
  const stock = env.DB.prepare(`SELECT product,COUNT(*) AS n,COUNT(costCents) AS priced,MIN(costCents) AS low,MAX(costCents) AS high FROM current_inventory
    WHERE orderId IS NULL AND batchOrderId IS NULL GROUP BY product`).all<{product:string;n:number;priced:number;low:number|null;high:number|null}>();

  const [supply,recent,inventory]=await Promise.all([policies,history,stock]);
  return Promise.all(products.map(async (product):Promise<EarningsEstimate>=>{
    const {productKey,priceCents,name,rateBps}=product;
    let pool=product.commissionCents;
    const rule:EarningsEstimate["rule"]=rateBps!=null ? {mode:"percent",value:rateBps} : pool!=null ? {mode:"fixed",value:pool} : undefined;
    const key=agentSupplyKey(productKey,name);
    const policy=supply.get(key);
    const keys=catalogStockKeys(key);
    const batches=inventory.results.filter(s=>keys.includes(s.product));
    const count=batches.reduce((n,b)=>n+b.n,0);
    const provisional=policy?.unitCents;
    const base={productKey,priceCents,rule,stockStatus:includeStock?product.stockStatus:undefined};
    const missing=(reason:EarningsEstimate["reason"]):EarningsEstimate=>({...base,cents:null,source:"missing",reason});
    if (!rule) return missing("unset");
    let source:EarningsEstimate["source"]="fixed";
    if (rateBps===0) pool=0;
    else if (rateBps!=null) {
      const plan=productKey===museOld.id?museOld.id:productKey===muse310.id?muse310.id:productKey==="museAccount"?"museWarranty":productKey.startsWith("muse-token:")?name:productKey.slice(4);
      const missingCount=batches.reduce((n,b)=>n+b.n-b.priced,0);
      const unit=batches[0]?.low;
      const uniform=!missingCount && unit!=null && batches.every(b=>b.low===unit && b.high===unit);
      let cost=provisional ?? (uniform ? unit : undefined);
      source=provisional==null ? "stock" : policy?.fixedCost ? "manual" : "provisional";
      if (allowQuotes && !count && cost==null) {
        cost=await agentQuoteCents(env,key,policy);
        if (cost!=null) source="quote";
      }
      if (!count && cost==null && plan!=="museWarranty" && upstreamOn(key,policy)) {
        cost=recent.results.find(r=>r.plan===plan)?.cents;
        source="history";
      }
      if (cost==null) return missing("cost");
      pool=Math.floor((Math.max(0,priceCents-cost)*rateBps+5000)/10000);
    }
    if (pool==null || pool>priceCents) return missing("review");
    return {...base,source,cents:pool};
  }));
}

// The directory only needs binding status. Never return the phone hash.
function agentMail(env:Env, key="agent-access:"+crypto.randomUUID()){
  return async(email:string,title:string,html:string,text:string)=>{
    try {await sendEmail(env,key,title,html,text,email,[],"buyer_delivery");}
    catch {throw new HttpError(503,"邮件发送失败，请稍后再试");}
  };
}
function clearAccess(env:Env,id:string){
  return ["agent_email","agent_keys","agent_totp"].map(table=>env.DB.prepare("DELETE FROM "+table+" WHERE agentId=?").bind(id));
}
async function emailCreation(env:Env,email:string,id:string,salt:string,statements:Parameters<Env["DB"]["batch"]>[0]){
  if(email){
    if(!hasEmailConfig(env))throw new HttpError(503,"请先配置邮件服务");
    statements.push(env.DB.prepare("INSERT INTO agent_email(agentId,email,salt) VALUES(?,?,?)").bind(id,email,salt));
  }
  try {await env.DB.batch(statements);}
  catch(error){if(String(error).includes("agent_email.email"))throw new HttpError(409,"该邮箱已关联代理账号");throw error;}
  if(!email)return false;
  try {await invite(env.DB,id,salt,email,agentMail(env));return true;}
  catch {return false;}
}
const phoneBoundSql = "EXISTS(SELECT 1 FROM agent_phones ph JOIN agent_credentials ac ON ac.agentId=ph.agentId AND ac.salt=ph.salt WHERE ph.agentId=a.id) AS phoneBound";
async function agentApi(env: Env, request: Request, path: string, ctx: ExecutionContextLike) {
  const smsEnabled = env.AGENT_SMS_ENABLED === "true" && smsReady(env);
  if (path === "/api/agent/login-mode" && request.method === "GET") return json({sms:smsEnabled});
  function signedIn(session: string) {
    const secure=new URL(request.url).protocol === "https:";
    return json({ok:true},200,{"Set-Cookie":`agent_session=${session}; HttpOnly; SameSite=${secure?"None":"Lax"}; Path=/api/agent; Max-Age=28800${secure?"; Secure":""}`});
  }
  if(path==="/api/agent/access" && request.method==="POST"){
    if(request.headers.get("Origin")!==new URL(request.url).origin)throw new HttpError(403,"请从正式代理工作台登录");
    const input=await body(request,32768);
    await limit(env,request,input.send===true?"agent-access-send":"agent-access-check",input.send===true?8:30,900);
    const cookie=request.headers.get("Cookie")?.match(/(?:^|;\s*)agent_session=([a-f0-9]{64})(?:;|$)/)?.[1]||"";
    const sessionHash=await hash(cookie);
    const result=await agentAccess(env,input,agentMail(env),sessionHash,signedIn,hash,async phoneHash=>{
      if(!smsEnabled||await hash("agent-phone:"+adminPhone(input.phone))!==phoneHash)throw new HttpError(400,"请填写已绑定的手机号");
      await loginSms(env,request,input,input.send===true,"agent-pay:"+sessionHash);
    },()=>{void publishPartner(env,"activated",ctx);});
    return result instanceof Response?result:json(result,200,{"Cache-Control":"no-store"});
  }
  if (smsEnabled && (path === "/api/agent/login-code" || path === "/api/agent/phone-login") && request.method === "POST") {
    const send = path.endsWith("login-code");
    if (!send) await limit(env,request,"agent-verify",8,900);
    const input = await body(request);
    const key = await hash("agent-phone:" + adminPhone(input.phone));
    const account = await env.DB.prepare(`SELECT p.agentId,p.revision FROM agent_phones p
      JOIN active_agent_links a ON a.id=p.agentId JOIN agent_credentials c ON c.agentId=a.id AND c.salt=p.salt
      WHERE p.phoneHash=?`).bind(key).first<{agentId:string;revision:string}>();
    await loginSms(env,request,input,send,"agent-login:" + account?.revision,!!account);
    if (send) return json({ok:true});
    if (!account) throw new HttpError(401,"手机号或验证码无效");
    const session = await hash(crypto.randomUUID()+crypto.randomUUID());
    const created = await env.DB.prepare(`INSERT INTO agent_sessions(hash,agentId,expiresAt,authenticatedAt)
      SELECT ?,a.id,?,? FROM active_agent_links a JOIN agent_phones p ON p.agentId=a.id
      JOIN agent_credentials c ON c.agentId=a.id AND c.salt=p.salt
      WHERE p.agentId=? AND p.revision=? AND p.phoneHash=?`)
      .bind(await hash(session),Date.now()+28800000,Date.now(),account.agentId,account.revision,key).run();
    if (!created.meta.changes) throw new HttpError(401,"账号状态已变更，请重新登录");
    return signedIn(session);
  }
  if (path === "/api/agent/login" && request.method === "POST") {
    await limit(env,request,"agent-login",8,900);
    const input=await body(request), code=str(input.code,32), password=typeof input.password === "string" ? input.password : "";
    if (!/^[a-f0-9]{32}$/.test(code) || password.length<12 || password.length>256) throw new HttpError(401,"代理账号或密码不正确");
    const agent=await env.DB.prepare("SELECT a.id,c.salt,c.passwordHash,c.iterations FROM active_agent_links a JOIN agent_credentials c ON c.agentId=a.id WHERE a.referralCode=?").bind(code).first<{id:string;salt:string;passwordHash:string;iterations:number}>();
    const candidate=await deriveAgentPassword(password,agent?.salt || "0".repeat(32),agent?.iterations || 100000);
    if (!agent || !same(candidate,agent.passwordHash)) throw new HttpError(401,"代理账号或密码不正确");
    const session=await hash(crypto.randomUUID()+crypto.randomUUID());
    const inserted=await env.DB.prepare("INSERT INTO agent_sessions(hash,agentId,expiresAt,authenticatedAt) SELECT ?,id,?,? FROM agents WHERE id=? AND status='active' AND EXISTS(SELECT 1 FROM agent_credentials WHERE agentId=agents.id AND salt=?)").bind(await hash(session),Date.now()+8*3600000,Date.now(),agent.id,agent.salt).run();
    if (!inserted.meta.changes) throw new HttpError(401,"代理账号或密码不正确");
    return signedIn(session);
  }
  const session=request.headers.get("Cookie")?.match(/(?:^|;\s*)agent_session=([a-f0-9]{64})(?:;|$)/)?.[1] || "";
  const agent=session && await env.DB.prepare(`SELECT a.id,a.name,a.referralCode,a.partnerId,a.isPartner,${phoneBoundSql},s.authenticatedAt,
    EXISTS(SELECT 1 FROM agent_email e JOIN agent_credentials c ON c.agentId=e.agentId AND c.salt=e.salt WHERE e.agentId=a.id AND e.verified=1) emailBound,
    EXISTS(SELECT 1 FROM agent_totp f WHERE f.agentId=a.id) totp,
    (SELECT COUNT(*) FROM agent_keys k WHERE k.agentId=a.id) keyCount FROM agent_sessions s JOIN active_agent_links a ON a.id=s.agentId WHERE s.hash=? AND s.expiresAt>?`).bind(await hash(session),Date.now()).first<{id:string;name:string;referralCode:string;partnerId:string|null;isPartner:number;phoneBound:number;emailBound:number;authenticatedAt:number;totp:number;keyCount:number}>();
  if (!agent) throw new HttpError(401,"请登录代理工作台");
  const bindingRequired = env.AGENT_SMS_ENABLED === "true" && !agent.phoneBound && !agent.emailBound;
  if (path === "/api/agent/me" && request.method === "GET") {
    const support = bindingRequired ? null : await env.DB.prepare("SELECT wechat,qq,qrKey FROM agent_support WHERE agentId=?").bind(agent.id).first();
    const paid = agent.isPartner ? await env.DB.prepare("SELECT tier,rateBps FROM paid_partners WHERE agentId=?").bind(agent.id).first<{tier:string;rateBps:number}>() : null;
    const upgradePlans = paid && !agent.partnerId ? partnerUpgradePlans.filter(plan=>plan.fromTier===paid.tier && plan.shareBps>paid.rateBps)
      .map(plan=>({id:plan.id,configured:vibePayConfigured(env) && !!vibePayOutProductIdForKey(env,plan.id)})) : [];
    const pendingUpgrade = upgradePlans.length && !bindingRequired ? await env.DB.prepare(`
      SELECT o.id FROM partner_upgrades u JOIN orders o ON o.id=u.orderId WHERE u.agentId=?
      AND (o.status IN ('reported','processing') OR (o.status='pending' AND o.expiresAt>?)) LIMIT 1`)
      .bind(agent.id,Date.now()).first<{id:string}>() : null;
    return json({membership:paid,upgradePlans,pendingUpgradeId:pendingUpgrade?.id,emailBound:!!agent.emailBound,keyCount:agent.keyCount,totp:!!agent.totp,canTotp:!!env.ADMIN_FACTOR_KEY,stepUp:true,bindingRequired,phoneBound:!!agent.phoneBound,smsEnabled,support,id:agent.id,name:agent.name,referralCode:agent.referralCode,role:agent.partnerId?"member":agent.isPartner?"partner":"agent"},200,{"Cache-Control":"no-store"});
  }
  if (bindingRequired && !(request.method === "POST" && ["/api/agent/phone-code","/api/agent/bind-phone","/api/agent/logout"].includes(path))) {
    throw new HttpError(403,"请先绑定手机号再进入代理工作台");
  }
  if (path === "/api/agent/upgrade" && request.method === "POST") {
    if (!agent.isPartner || agent.partnerId) throw new HttpError(403,"仅一级合伙人可以升级");
    const input = await body(request);
    if (input.expectedAgentId !== agent.id) throw new HttpError(409,"账号已切换，请刷新工作台");
    if (input.orderId) {
      await limit(env,request,"upgrade-status-"+agent.id,160,60);
      const row = await env.DB.prepare(`SELECT o.* FROM orders o JOIN partner_upgrades u ON u.orderId=o.id
        WHERE u.agentId=? AND o.id=? AND o.product='partner'`).bind(agent.id,str(input.orderId,64)).first<Row>();
      if (!row) throw new HttpError(404,"未找到本账号的升级订单");
      const synced = await syncVibePayOrder(env,row,undefined,input.forceVerify===true,ctx);
      const {id,planId,amountCents,status,vibePay,stockIssue,expiresAt} = await publicOrder(env,synced.row,"",!!synced.error);
      return json({id,planId,amountCents,status,vibePay,stockIssue,expiresAt},200,{"Cache-Control":"no-store"});
    }
    const plan = partnerUpgradePlans.find(item => item.id === input.planId);
    if (!plan || input.expectedUnitPriceCents !== plan.priceCents) throw new HttpError(400,"升级档位或金额无效，请刷新后重试");
    if (!agent.emailBound) throw new HttpError(409,"请先验证合伙人邮箱");
    const email = await env.DB.prepare("SELECT email FROM agent_email WHERE agentId=? AND verified=1").bind(agent.id).first<{email:string}>();
    if (!email) throw new HttpError(409,"请先绑定合伙人邮箱");
    return createOrder(env, request, {
      requestId:input.requestId, product:"partner", planId:plan.id, expectedUnitPriceCents:plan.priceCents,
      method:"alipay", quantity:1, email:email.email,
    }, ctx, {agentId:agent.id,plan});
  }
  if (smsEnabled && (path === "/api/agent/phone-code" || path === "/api/agent/bind-phone") && request.method === "POST") {
    const input = await body(request);
    if (input.expectedAgentId !== agent.id) throw new HttpError(409,"账号已变更，请刷新");
    const phone = adminPhone(input.phone);
    if (!phone) throw new HttpError(400,"请输入有效手机号");
    const send = path.endsWith("phone-code");
    await limit(env,request,"bind-phone-"+agent.id,10,900);
    const credentials = await env.DB.prepare("SELECT salt,passwordHash,iterations FROM agent_credentials WHERE agentId=?")
      .bind(agent.id).first<{salt:string;passwordHash:string;iterations:number}>();
    if (!credentials) throw new HttpError(401,"请重新登录");
    if(agent.emailBound && agent.authenticatedAt<Date.now()-300000)throw new HttpError(403,"请重新登录，在 5 分钟内绑定手机");
    if (!send && !agent.emailBound) {
      const password = typeof input.password === "string" ? input.password : "";
      if (password.length<12 || password.length>256 || !same(await deriveAgentPassword(password,credentials.salt,credentials.iterations),credentials.passwordHash))
        throw new HttpError(400,"当前账号密码不正确");
    }
    const sessionHash = await hash(session);
    await loginSms(env,request,input,send,"agent-bind:" + sessionHash);
    if (send) return json({ok:true});
    const now = Date.now(), revision = crypto.randomUUID();
    const [bound] = await env.DB.batch([
      env.DB.prepare(`INSERT OR IGNORE INTO agent_phones(agentId,phoneHash,salt,revision)
        SELECT a.id,?,c.salt,? FROM active_agent_links a JOIN agent_credentials c ON a.id=c.agentId
        JOIN agent_sessions s ON s.agentId=a.id WHERE a.id=? AND c.salt=? AND s.hash=? AND s.expiresAt>?
        AND NOT EXISTS (SELECT 1 FROM agent_phones WHERE phoneHash=? AND agentId<>a.id)
        ON CONFLICT(agentId) DO UPDATE SET phoneHash=excluded.phoneHash,salt=excluded.salt,revision=excluded.revision`)
        .bind(await hash("agent-phone:"+phone),revision,agent.id,credentials.salt,sessionHash,now,await hash("agent-phone:"+phone)),
      env.DB.prepare("INSERT INTO agent_audit(action,agentId,createdAt) SELECT 'phone_bound',agentId,? FROM agent_phones WHERE revision=?").bind(now,revision),
      env.DB.prepare("DELETE FROM agent_sessions WHERE agentId=? AND hash<>? AND EXISTS(SELECT 1 FROM agent_phones WHERE revision=?)").bind(agent.id,sessionHash,revision),
    ]);
    if (!bound.meta.changes) throw new HttpError(409,"手机号已绑定其他账号或登录已失效");
    return json({ok:true});
  }
  if (path === "/api/agent/support" && request.method==="POST") {
    await limit(env,request,"agent-support-"+agent.id,30,3600);
    const data=await body(request,360000);
    if (data.expectedAgentId!==agent.id) throw new HttpError(409,"账号已变化，请刷新");
    const {wechat,qq,qr}=data;
    if (typeof wechat!=="string" || (wechat && !/^[a-zA-Z0-9_-]{5,32}$/.test(wechat)) ||
        typeof qq!=="string" || (qq && !/^[1-9]\d{4,11}$/.test(qq))) throw new HttpError(400,"请检查微信号或 QQ 号");
    const previous=await env.DB.prepare("SELECT qrKey,qrData FROM agent_support WHERE agentId=?").bind(agent.id).first<{qrKey:string;qrData:string}>();
    let qrKey=previous?.qrKey ?? null, qrData=previous?.qrData ?? null;
    if (qr===null) {qrKey=null;qrData=null;}
    else if (qr!==undefined) {
      if (typeof qr!=="string" || !/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(qr) || qr.length%4 || !atob(qr).endsWith("\xff\xd9"))
        throw new HttpError(400,"请重新选择微信二维码");
      qrData=qr;
      qrKey=crypto.randomUUID();
    }
    if (!wechat && !qq && !qrKey) await env.DB.prepare("DELETE FROM agent_support WHERE agentId=?").bind(agent.id).run();
    else await env.DB.prepare("INSERT OR REPLACE INTO agent_support(agentId,wechat,qq,qrKey,qrData) VALUES(?,?,?,?,?)")
      .bind(agent.id,wechat,qq,qrKey,qrData).run();
    return json({wechat,qq,qrKey});
  }
  if (path === "/api/agent/estimates" && request.method === "GET") {
    await limit(env,request,"earnings-"+agent.id,12,60);
    return json({agentId:agent.id,items:await agentEstimates(env,agent,new URL(request.url).searchParams.get("stock")==="1")},200,{"Cache-Control":"private,no-store"});
  }
  if (path === "/api/agent/team") {
    if (!agent.isPartner || agent.partnerId) throw new HttpError(403,"仅一级合伙人可管理二级代理");
    if (request.method === "GET") {
      const [members,rules,products]=await Promise.all([
        env.DB.prepare(`SELECT a.id,a.name,a.referralCode,a.status,${phoneBoundSql}
        FROM agent_team t JOIN agents a ON a.id=t.memberId WHERE t.partnerId=? AND NOT EXISTS (SELECT 1 FROM agent_team_removals d WHERE d.memberId=t.memberId) ORDER BY a.status,a.createdAt DESC`).bind(agent.id).all(),
        env.DB.prepare(`SELECT r.* FROM agent_team_rules r
        JOIN agent_team t ON r.memberId=t.memberId WHERE t.partnerId=? AND NOT EXISTS (SELECT 1 FROM agent_team_removals d WHERE d.memberId=t.memberId)`).bind(agent.id).all(),
        agentProducts(env.DB),
      ]);
      return json({agentId:agent.id,members:members.results,rules:rules.results,products},200,{"Cache-Control":"no-store"});
    }
    if (request.method !== "POST") throw new HttpError(405,"无效操作");
    const data=await body(request), now=Date.now();
    if (data.expectedAgentId !== agent.id) throw new HttpError(409,"账号已切换，请刷新");
    if (data.action === "create") {
      await limit(env,request,"team-create",20,3600);
      const email=data.email!=null?address(data.email):"";
      const name=str(data.name,80), password=email?crypto.randomUUID()+crypto.randomUUID():typeof data.password === "string" ? data.password : "";
      if (!name || password.length<12 || password.length>256) throw new HttpError(400,"请填写名称和至少 12 位密码");
      const id=crypto.randomUUID(), code=crypto.randomUUID().replaceAll("-",""), salt=crypto.randomUUID().replaceAll("-","");
      const digest=await deriveAgentPassword(password,salt);
      const sent=await emailCreation(env,email,id,salt,[
        env.DB.prepare("INSERT INTO agents(id,name,referralCode,status,createdAt) SELECT ?,?,?,'active',? WHERE EXISTS(SELECT 1 FROM active_agent_links WHERE id=? AND isPartner=1)").bind(id,name,code,now,agent.id),
        env.DB.prepare("INSERT INTO agent_team(memberId,partnerId) VALUES(?,?)").bind(id,agent.id),
        env.DB.prepare("INSERT INTO agent_credentials(agentId,salt,passwordHash,iterations,createdAt) VALUES(?,?,?,100000,?)").bind(id,salt,digest,now),
        env.DB.prepare("INSERT INTO agent_audit(action,agentId,createdAt) VALUES('team_create',?,?)").bind(id,now),
      ]);
      return json({id,sent,member:{id,name,referralCode:code,status:"active",phoneBound:0}},201,{"Cache-Control":"no-store"});
    }
    const id=str(data.memberId,64);
    if (!await env.DB.prepare("SELECT 1 FROM agent_team t WHERE memberId=? AND partnerId=? AND NOT EXISTS (SELECT 1 FROM agent_team_removals d WHERE d.memberId=t.memberId)").bind(id,agent.id).first()) throw new HttpError(403,"无权管理该账号");
    if (data.action==="remove") {
      if (data.confirmed!==true) throw new HttpError(400,"请确认删除该二级代理");
      const [removed]=await env.DB.batch([
        env.DB.prepare(`INSERT OR IGNORE INTO agent_team_removals(memberId,removedAt)
          SELECT memberId,? FROM agent_team WHERE memberId=? AND partnerId=?`).bind(now,id,agent.id),
        env.DB.prepare("INSERT INTO agent_audit(action,agentId,createdAt) SELECT 'team_remove',?,? WHERE changes()=1").bind(id,now),
        env.DB.prepare("UPDATE agents SET status='disabled' WHERE id=?").bind(id),
        env.DB.prepare("DELETE FROM agent_sessions WHERE agentId=?").bind(id),
        ...clearAccess(env,id),env.DB.prepare("DELETE FROM agent_phones WHERE agentId=?").bind(id),
        env.DB.prepare("DELETE FROM agent_credentials WHERE agentId=?").bind(id),
      ]);
      if (!removed.meta.changes) throw new HttpError(409,"该代理已删除，请刷新");
      return json({ok:true});
    }
    if (data.action === "resetPassword") {
      await limit(env,request,"team-reset-"+agent.id,20,3600);
      const password=data.password;
      if (typeof password!=="string" || password.trim().length<12 || password.length>256)
        throw new HttpError(400,"密码需为 12 至 256 位");
      const salt=crypto.randomUUID().replaceAll("-","");
      const digest=await deriveAgentPassword(password,salt);
      await env.DB.batch([
        ...clearAccess(env,id),env.DB.prepare("DELETE FROM agent_phones WHERE agentId=?").bind(id),
        env.DB.prepare("UPDATE agent_credentials SET salt=?,passwordHash=?,iterations=100000 WHERE agentId=?").bind(salt,digest,id),
        env.DB.prepare("DELETE FROM agent_sessions WHERE agentId=?").bind(id),
        env.DB.prepare("INSERT INTO agent_audit(action,agentId,createdAt) VALUES('team_password_reset',?,?)").bind(id,now),
      ]);
      return json({ok:true});
    }
    if (data.action === "status" && (data.status === "active" || data.status === "disabled")) {
      await env.DB.batch([
        env.DB.prepare("UPDATE agents SET status=? WHERE id=? AND NOT EXISTS (SELECT 1 FROM agent_team_removals WHERE memberId=agents.id) AND NOT EXISTS (SELECT 1 FROM agent_removals WHERE agentId=agents.id)").bind(data.status,id),
        env.DB.prepare("DELETE FROM agent_sessions WHERE agentId=?").bind(id),
        env.DB.prepare("INSERT INTO agent_audit(action,agentId,createdAt) VALUES(?,?,?)").bind("team_"+data.status,id,now),
      ]);
      return json({ok:true});
    }
    if (data.action === "rule") {
      const {mode,value}=data;
      const targets=await rateTargets(env.DB,data,mode==="percent");
      if ( (mode!=="fixed" && mode!=="percent") || typeof value!=="number" ||
        !Number.isSafeInteger(value) || value<0 || value>(mode==="percent"?10000:targets[0].priceCents)) throw new HttpError(400,"请输入有效的金额或 0 到 100 的百分比");
      await env.DB.batch(targets.flatMap(product=>[
        env.DB.prepare(`INSERT INTO agent_team_rules(memberId,productKey,mode,value,updatedAt) VALUES(?,?,?,?,?)
          ON CONFLICT(memberId,productKey) DO UPDATE SET mode=excluded.mode,value=excluded.value,updatedAt=excluded.updatedAt`)
          .bind(id,product.productKey,mode,value,now),
        env.DB.prepare("INSERT INTO agent_audit(action,agentId,productKey,amountCents,rateBps,createdAt) VALUES(?,?,?,?,?,?)")
          .bind("team_"+mode,id,product.productKey,mode==="fixed"?value:null,mode==="percent"?value:null,now),
      ]));
      return json({ok:true,rules:targets.map(({productKey})=>({memberId:id,productKey,mode,value}))});
    }
    throw new HttpError(400,"无效操作");
  }
  if (agent.partnerId && !["/api/agent/me","/api/agent/orders","/api/agent/prices","/api/agent/logout"].includes(path)) {
    throw new HttpError(403,"二级代理由一级合伙人直接结算");
  }
  if (path === "/api/agent/push-key" && request.method === "GET") { if (!env.PUSH_PUBLIC_KEY || !env.PUSH_PRIVATE_KEY) throw new HttpError(503,"手机推送尚未配置"); return json({publicKey:env.PUSH_PUBLIC_KEY}); }
  if (path === "/api/agent/push-subscribe" && request.method === "POST") {
    const sub=pushSubscription((await body(request)).subscription);if(!sub)throw new HttpError(400,"手机推送订阅无效");
    const existing=await env.DB.prepare("SELECT agentId FROM agent_push_subscriptions WHERE endpoint=?").bind(sub.endpoint).first<{agentId:string}>();
    if(existing && existing.agentId!==agent.id)throw new HttpError(409,"此设备已关联其他代理，请先退出并解除通知订阅");
    await env.DB.prepare("INSERT INTO agent_push_subscriptions(endpoint,agentId,subscription,createdAt) VALUES(?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET subscription=excluded.subscription WHERE agentId=excluded.agentId").bind(sub.endpoint,agent.id,JSON.stringify(sub),Date.now()).run();return json({ok:true});
  }
  if (path === "/api/agent/push-unsubscribe" && request.method === "POST") {
    const endpoint=str((await body(request)).endpoint,2048);await env.DB.batch([env.DB.prepare("DELETE FROM agent_push_subscriptions WHERE endpoint=? AND agentId=?").bind(endpoint,agent.id),env.DB.prepare("DELETE FROM agent_push_outbox WHERE endpoint=? AND agentId=?").bind(endpoint,agent.id)]);return json({ok:true});
  }
  if (path === "/api/agent/push-test" && request.method === "POST") {
    await limit(env,request,"agent-push-test",10,3600);const endpoint=str((await body(request)).endpoint,2048);
    const row=await env.DB.prepare("SELECT subscription FROM agent_push_subscriptions WHERE endpoint=? AND agentId=?").bind(endpoint,agent.id).first<{subscription:string}>();if(!row)throw new HttpError(404,"请先开启手机推送");
    let sub:PushSubscription|null=null;try{sub=pushSubscription(JSON.parse(row.subscription));}catch{} if(!sub)throw new HttpError(409,"推送订阅无效，请重新开启");
    try{const res=await deliverPush(env,sub,"代理工作台测试提醒","手机推送已连接。",`agent-test:${Date.now()}`);if(!res.ok)throw new Error("push_failed");}catch{throw new HttpError(502,"测试推送未送达，请检查网络或通知设置");}return json({ok:true});
  }

  if (path === "/api/agent/prices" && request.method === "GET") {
    const [catalog,splits]=await Promise.all([
      payeeCatalog(env.DB,agent.partnerId ?? agent.id),
      agent.partnerId ? env.DB.prepare("SELECT productKey,mode,value FROM agent_team_rules WHERE memberId=?")
        .bind(agent.id).all<{productKey:string;mode:ShareMode;value:number}>() : null,
    ]);
    // The ten-second refresh never calls suppliers. Only send the viewer's own amount.
    const pools=agent.isPartner || agent.partnerId ? await estimatePools(env,catalog,false,false) : null;
    const items=catalog.map(({rateBps,commissionCents,...product},i)=>{
      const pool=pools?.[i];
      if (!splits) return {...product,rateBps,commissionCents,takeHomeCents:pool?.cents,pendingReason:pool?.reason};
      const split=splits.results.find(r=>r.productKey===product.productKey);
      const pendingReason=!split ? "unset" : pool?.reason==="unset" ? "upstream" : pool?.reason;
      const takeHomeCents=split && pool?.cents!=null ? memberShare(pool.cents,split.mode,split.value) : null;
      return {...product,commissionCents:split?.mode==="fixed"?split.value:null,
        splitBps:split?.mode==="percent"?split.value:null,pendingReason,takeHomeCents};
    });
    return json({agentId:agent.id,items},200,{"Cache-Control":"private,no-store"});
  }
  if (path === "/api/agent/orders" && request.method === "GET") {
    const fields=agent.partnerId
      ? "t.memberCents AS commissionCents,t.splitMode,t.splitValue"
      : "a.commissionCents,t.memberId,t.memberName,t.memberCents,t.splitMode,t.splitValue";
    const where=agent.partnerId?"t.memberId=?":"a.agentId=?";
    const rows=await env.DB.prepare(`SELECT o.code,o.title,o.status,o.createdAt,o.quantity,o.amountCents,${fields},a.ruleVersion,
      CASE WHEN c.state='hold' THEN 'hold' WHEN c.state='refunded' THEN 'refunded'
        WHEN t.memberId IS NOT NULL AND t.splitMode IS NULL AND ?=1 THEN 'unconfigured'
        WHEN a.commissionCents IS NULL THEN 'cost_pending' WHEN a.ruleVersion=0 THEN 'unconfigured'
        WHEN a.commissionCents>o.amountCents THEN 'review'
        WHEN o.status!='complete' OR o.paidAt IS NULL OR o.completedAt IS NULL THEN 'awaiting'
        WHEN ((MAX(o.paidAt,o.completedAt)+28800000)/86400000+1)*86400000-28800000>? THEN 'pending'
        ELSE 'matured' END AS commissionState
      FROM agent_order_commissions a JOIN orders o ON o.id=a.orderId
      LEFT JOIN agent_team_splits t ON t.orderId=a.orderId
      LEFT JOIN commission_controls c ON c.orderId=a.orderId
      WHERE ${where} ORDER BY o.createdAt DESC LIMIT 100`).bind(Number(!!agent.partnerId),Date.now(),agent.id).all();
    const orders = agent.isPartner || agent.partnerId
      ? rows.results.map(row => {
          if (row.status==="complete" && row.commissionState!=="awaiting") return row;
          return {...row,commissionCents:null,memberCents:undefined,commissionState:"awaiting"};
        })
      : rows.results;
    return json({agentId:agent.id,orders},200,{"Cache-Control":"no-store"});
  }
  if (path === "/api/agent/balance" && request.method === "GET") return json({agentId:agent.id,...await agentBalance(env.DB,agent.id,Date.now())});
  if(request.method==="POST" && (path==="/api/agent/payout-code"||path==="/api/agent/withdrawals")){
    const field=path.endsWith("payout-code")?"uploadUntil":"payoutUntil";
    const verified=await env.DB.prepare("UPDATE agent_sessions SET "+field+"=0 WHERE hash=? AND "+field+">?").bind(await hash(session),Date.now()).run();
    if(!verified.meta.changes)throw new HttpError(403,"请重新进行提现身份验证");
  }
  if (path === "/api/agent/payout-code" && request.method === "POST") {
    await limit(env,request,"agent-payout-code",15,3600);
    if (Number(request.headers.get("Content-Length")) > 550000) throw new HttpError(413,"图片过大，请上传 500 KB 以内的图片");
    if (!request.headers.get("Content-Type")?.startsWith("multipart/form-data;")) throw new HttpError(415,"请选择图片上传");
    const reader=request.body?.getReader(); if (!reader) throw new HttpError(400,"请选择图片上传");
    const chunks:Uint8Array[]=[]; let size=0;
    while (true) { const part=await reader.read(); if (part.done) break; size+=part.value.length; if (size>550000) { await reader.cancel(); throw new HttpError(413,"图片过大，请上传 500 KB 以内的图片"); } chunks.push(part.value); }
    const bytesBody=new Uint8Array(size);let offset=0;for (const chunk of chunks) {bytesBody.set(chunk,offset);offset+=chunk.length;}
    let form:FormData;try { form=await new Response(bytesBody,{headers:{"Content-Type":request.headers.get("Content-Type")!}}).formData(); } catch { throw new HttpError(400,"图片格式无效"); }
    const method=form.get("method"), image=form.get("image");
    if (form.get("expectedAgentId") !== agent.id) throw new HttpError(409,"代理账号已变化，请重新登录核对");
    if ((method !== "alipay" && method !== "wechat") || !(image instanceof File) || image.size < 16 || image.size > 500000) throw new HttpError(400,"请选择收款方式并上传 500 KB 以内的图片");
    const bytes=new Uint8Array(await image.arrayBuffer());
    const png=bytes[0]===137 && bytes[1]===80 && bytes[2]===78 && bytes[3]===71 && bytes[4]===13 && bytes[5]===10 && bytes[6]===26 && bytes[7]===10;
    const jpeg=bytes[0]===255 && bytes[1]===216 && bytes[2]===255;
    if (!png && !jpeg) throw new HttpError(400,"仅支持 PNG 或 JPG 图片");
    const id=crypto.randomUUID(), now=Date.now();
    await env.DB.prepare("INSERT INTO agent_payout_codes(id,agentId,method,mime,image,createdAt) VALUES(?,?,?,?,?,?)").bind(id,agent.id,method,png?"image/png":"image/jpeg",base64(bytes),now).run();
    return json({id,method},200,{"Cache-Control":"no-store"});
  }
  if (path === "/api/agent/withdrawals" && request.method === "GET") {
    const requestId = new URL(request.url).searchParams.get("requestId");
    if (requestId !== null) {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) throw new HttpError(400,"提现请求编号无效");
      const id = await hash(`withdrawal:${agent.id}:${requestId}`);
      const rows = await env.DB.prepare("SELECT id,amountCents,status,requestedAt,dueAt FROM agent_withdrawals WHERE agentId=? AND id=?").bind(agent.id,id).all();
      return json({agentId:agent.id,requestId,withdrawals:rows.results},200,{"Cache-Control":"no-store"});
    }
    const rows=await env.DB.prepare("SELECT id,amountCents,status,requestedAt,dueAt FROM agent_withdrawals WHERE agentId=? ORDER BY requestedAt DESC LIMIT 100").bind(agent.id).all();
    return json({agentId:agent.id,withdrawals:rows.results});
  }
  if (path === "/api/agent/withdrawals" && request.method === "POST") {
    const input=await body(request), requestId=str(input.requestId,64), amount=input.amountCents, payoutCodeId=str(input.payoutCodeId,64);
    if (input.expectedAgentId !== agent.id) throw new HttpError(409,"代理账号已变化，请重新登录核对");
    if (!/^[0-9a-f-]{36}$/i.test(payoutCodeId)) throw new HttpError(400,"请先上传收款码");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId) || !Number.isSafeInteger(amount) || Number(amount)<=0 || Number(amount)>10000000) throw new HttpError(400,"提现金额或请求无效");
    await limit(env,request,"agent-withdrawal",20,3600);
    const id=await hash(`withdrawal:${agent.id}:${requestId}`), now=Date.now();
    await env.DB.batch([commissionReconciliation(env.DB,agent.id,now),withdrawalReservation(env.DB,agent.id,id,Number(amount),now,payoutCodeId),env.DB.prepare("INSERT OR IGNORE INTO withdrawal_notice_outbox(withdrawalId,nextAttemptAt) SELECT id,? FROM agent_withdrawals WHERE id=? AND agentId=?").bind(now,id,agent.id)]);
    const withdrawal=await env.DB.prepare("SELECT id,amountCents,status,requestedAt,dueAt,payoutCodeId FROM agent_withdrawals WHERE id=? AND agentId=?").bind(id,agent.id).first<{amountCents:number;payoutCodeId:string|null}>();
    if (!withdrawal) throw new HttpError(409,"可提现余额不足，请刷新后重试");
    if (withdrawal.amountCents!==amount || withdrawal.payoutCodeId!==payoutCodeId) throw new HttpError(409,"提现内容已改变，请重新提交");
    if (hasEmailConfig(env)) ctx.waitUntil(sendWithdrawalNotices(env));
    return json({withdrawal});
  }
  if (path === "/api/agent/logout" && request.method === "POST") { await env.DB.prepare("DELETE FROM agent_sessions WHERE hash=?").bind(await hash(session)).run(); const secure=new URL(request.url).protocol === "https:"; return json({ok:true},200,{"Set-Cookie":`agent_session=; HttpOnly; SameSite=${secure?"None":"Lax"}; Path=/api/agent; Max-Age=0${secure?"; Secure":""}`}); }
  throw new HttpError(404,"接口不存在");
}
async function eligibleInventoryProducts(_env: Env, order: Row): Promise<string[]> {
  return inventoryProducts(order);
}

const supplierNames: Record<string,string> = {G55108222:"AI源头",G30430004:"ai小头",G88230690:"AI贝贝",G24324524:"AI源头",G94215456:"售后渠道 A",G53967132:"售后渠道 B",G42078548:"售后渠道 A",G95786160:"huaiyesu",G88655555:"lzz_ai小铺",G75777360:"原货源商（名称待核实）",G82369242:"AI成品号源头",G63757710:"售后渠道 A",G17614190:"AI源头",G27467630:"muse源头|1卡1号",G37376813:"阿度AI账号批发",G43844575:"小白ai一手货源",G66668406:"AI贝贝"};
function safeSupplierMessage(value: unknown): string {
  if (typeof value !== "string") return "";
  const message=value.trim();
  return message.length <= 80 && /^[\p{Script=Han}\s，。！？：；（）]+$/u.test(message) ? message : "";
}
const unavailableSupplierMessages = new Set(["商品已下架","该商品已下架","商品不存在","该商品不存在","商品不存在或已下架","货源商品不存在或已下架","商品已售罄","该商品已售罄","库存不足","商品库存不足","商品无库存","商品已删除"]);
async function chooseSupplier(env: Env, order: Row, primary: string) {
  await requireUpstream(env,supplyKey(order.supplierPlan,order.title));
  const candidates = [primary, ...(order.supplierPlan ? SUPPLIER_BACKUPS[order.supplierPlan] || [] : [])];
  const available: Array<{goodsNo:string;supplierName:string;total:number;unitPrice:number | undefined;quantity:number;costPerUnit:number;balanceEnough:boolean}> = [];
  for (const goodsNo of candidates) {
    const quantity = goodsNo === "G88230690" ? 3 : order.quantity;
    let quote: { code:number; msg?:string; message?:string; data?: { total_amount?:number; unit_price?:number; available_quantity?:number; balance_enough?:boolean } };
    try { quote = await supplierRequest({appId:env.SUPPLIER_APP_ID!,secret:env.SUPPLIER_SECRET!},"purchase","quotePrice",{goods_no:goodsNo,quantity}) as typeof quote; }
    catch { throw new HttpError(502,"货源询价失败，未执行采购；请稍后重试。"); }
    if (quote.code !== 1 || !quote.data) {
      const reason=safeSupplierMessage(quote.msg || quote.message);
      if (unavailableSupplierMessages.has(reason)) continue;
      throw new HttpError(409,`货源 ${goodsNo} 询价未确认${reason ? `（${reason}）` : ""}，未执行采购。`);
    }
    if (quote.data.available_quantity === 0) continue;
    if (candidates.length > 1 && (typeof quote.data.available_quantity !== "number" || !Number.isFinite(quote.data.available_quantity) || quote.data.available_quantity < 0)) throw new HttpError(409,`货源 ${goodsNo} 库存未确认，无法安全比价；未执行采购。`);
    if (quantity > 1 && typeof quote.data.available_quantity === "number" && quote.data.available_quantity < quantity) continue;
    if (quantity > 1 && typeof quote.data.available_quantity !== "number") throw new HttpError(409,"备选货源库存未确认，未执行采购。");
    const total=Number(quote.data.total_amount);
    if (!Number.isFinite(total) || total <= 0) throw new HttpError(409,"货源价格未确认，未执行采购。");
    available.push({ goodsNo, supplierName:supplierNames[goodsNo] || "16688 货源", total, unitPrice:quote.data.unit_price, quantity, costPerUnit: Math.ceil(Math.round(total*100)/quantity), balanceEnough:quote.data.balance_enough === true });
  }
  if (!available.length) throw new HttpError(409,"已配置货源均缺货，未执行采购。");
  available.sort((a,b) => Math.round(a.total*100)/a.quantity-Math.round(b.total*100)/b.quantity);
  const selected=available[0];
  if (!selected.balanceEnough) throw new HttpError(409,`运营钱包余额不足，本次需 ¥${selected.total.toFixed(2)}（含手续费）。`);
  if (selected.costPerUnit * order.quantity > order.amountCents) throw new HttpError(409,"货源成本高于售价，未执行采购。");
  return {goodsNo:selected.goodsNo,supplierName:selected.supplierName,total:selected.total,unitPrice:selected.unitPrice,quantity:selected.quantity};
}

const gmailAccountGuide = `本商品为 Gmail 邮箱账号，仅保障 Gmail 邮箱收件正常；不保证 Gemini、GP 或其他第三方服务授权。注册地区和 2023–2026 年注册时间随机，不保证全新。供货商对首登售后时限有 30 分钟与一天两种表述，请从下单起 30 分钟内完成首次登录检查并及时联系店主。请使用 https://accounts.google.com/ 登录，并妥善更新账号安全资料；如发生封号或第三方服务问题，请按供货商实际售后规则处理。`;
const gmailBackupGuide = `Gmail 邮箱账号，注册时间和地区以实际账号为准。请尽快使用 https://accounts.google.com/ 登录并检查，妥善设置账号安全资料。供货商要求采购后 5 分钟内检查，登录后不售后；库存账号交付时该期限可能已经结束。如有问题请及时联系店主。`;
const plus15NewGuide = `Plus 老号：供货商提供 15 天质保，剩余有效期约 20–26 天。商品标称带 2 张重置卡，但供货商说明部分账号重置次数以实际库存为准。请勿换绑、修改密码或 2FA，否则不再提供质保。首次登录失败请在发货后 1 小时内联系售后；其他售后依照供货商规则处理。`;
const plusAccountGuide = `本商品为 Plus 成品账号，交付格式为账号、密码和 2FA。卡密有时效，请在购买后 20 分钟内完成兑换并检查首次登录。货源仅受理首次无法登录问题，20 分钟与 30 分钟的售后时限表述不一致，请按较短的 20 分钟及时联系售后。请保留北京时间和完整登录录屏。登录需用 2FA 生成验证码，可使用自己的验证器；货源提供 https://2fa.vip/，请谨慎保护 2FA 密钥。`;
const freeAccountGuide = `此商品为 GPT Free 白号，不含 Plus 和半价资格，可换绑邮箱。请在收到后 1 小时内首次登录检查。使用账号和密码在 ChatGPT 官方页面登录，按提示使用 2FA 密钥生成验证码（可使用本地验证器；货源提供 https://2fa.fun/）。本商品不含接码服务，如有问题请联系店主。`;
const qualificationGuide = `请使用电脑登录，手机端可能不显示优惠。\n1. 使用收到的账号、密码登录 ChatGPT 官方网页；如需 2FA 验证，可使用验证器或 https://2fa.fun/ 获取验证码。\n2. 点击 Upgrade to Plus（升级 Plus），在支付页面查看是否显示半价优惠。\n3. 准备官方支持的支付卡，并确保余额充足；也可自行选购有额度的虚拟卡。\n4. 仅在官方支付页面填写卡号、有效期及 CVV，确认订阅。\n5. 请尽快使用优惠，一个月半价资格未使用可能失效；如需更长优惠，可考虑两个月或三个月资格。首登如需邮箱验证码，请联系商家协助更换账号。`;
const newQualificationGuide = `此商品是半价资格账号，不含 Plus 订阅。半价资格为 1–3 个月随机，实际期限以账号显示为准。若收到 Go 试用号，请联系店主更换。请在 1 小时内首次登录并检查账号。
1. 使用收到的账号和密码登录 ChatGPT 官方网页；如需双重验证，请使用验证器生成一次性验证码（可参考 https://2fa.fun/）。
2. 点击 Upgrade to Plus，在官方支付页面确认是否显示半价优惠。
3. 使用官方支持的支付卡，在官方支付页面填写卡片信息并完成订阅；请勿将卡号或验证码发送给他人。
4. 升级后检查订阅状态。供货商只保证账号具备优惠资格，不保证支付一定成功。本商品不含接码服务；如需协助请联系店主。`;
const supplier637Guide = `本商品是 Plus 半价资格账号，不含 Plus 订阅；资格为 1–3 个月随机，以实际账号为准。若收到 Go 试用号，请联系店主更换。请在 1 小时内首次登录检查。
1. 使用收到的账号和密码登录 ChatGPT 官方网页；如需 2FA 验证，可使用验证器或 https://2fa.fun/ 获取验证码。
2. 点击 Upgrade to Plus（升级 Plus），在官方支付页面查看半价优惠。
3. 准备官方支持的支付卡并确保余额充足。供货商建议可使用 Dora Card（https://www.dora-card.com/login），选卡时尽量选择 4361 号段；也可自行选择其他有额度的卡。
4. 仅在官方支付页面填写卡号、有效期和 CVV，确认订阅并检查状态。供货商只保证账号具备优惠资格，不保证支付一定成功；商品不含接码服务。`;
const vietnamPlusGuide = `GPT Plus 个人独享成品号。质保期限及赠送月份以购买时的商品说明为准，办理请联系店主。交付格式为账号 | 密码 | 2FA 原始密钥，竖线是分隔符，不要一起输入。
1. 打开 ChatGPT 官方登录网页，在邮箱输入框输入账号，不要选择 Google 或 iCloud 登录；再输入密码。
2. 使用自己的验证器或供货商提供的 https://2fa.fun/index.html 根据 2FA 原始密钥生成验证码，输入验证码完成登录。请妥善保管密钥。
3. 按供货商要求在货源采购后 1 小时内修改 2FA，并在账号安全的活动会话中移除其他设备。遇到邮箱验证或无法修改时不要退出账号，及时联系店主。
账号使用一次性 Gmail 注册，该邮箱无法辅助后续修改或找回；不含接码服务，使用需要手机验证码的功能时需自行接码。禁止反代使用。质保期间如遇符合条件的异常，请联系店主处理。`;
const museBasicLoginGuide = `Muse 基础款首次登录（含 10 亿 Token，不含 7 天质保）
1. 打开 Muse 登录页面，输入发货邮件中标注的「Muse 登录账号」，让 Muse 发送验证码。若收到的是「邮箱----网址」，请用四条横线前的邮箱登录，不要复制横线或网址。
2. 复制邮件中的「邮箱验证码获取地址」到浏览器打开；若是原始卡密，只复制四条横线后面的完整网址。
3. 在该网页查看 Muse 发来的验证码，再回到 Muse 输入验证码完成登录。
4. 登录后检查账号及 Token 额度。若邮件没有提供验证码获取方式、无法登录或额度异常，请保留订单号并联系店主。
更改邮箱或密码前，请先查看该账号的随单说明；没有对应说明时请先联系店主。`;
const muse438Guide = `Muse 基础款，包含 10 亿 Token，不含 7 天质保。供货商对首次登录保障时限有 1 小时和 24 小时两种表述，请按较短的 1 小时内检查；首次登录成功后保障失效；请登录后立即将邮箱换绑为自己的邮箱。如有问题请联系店主。`;
const muse666Guide = `本商品为 Muse 基础款，账号包含 10 亿 Token，不含 7 天质保。货源仅保障 1 小时内首次登录成功；首次登录成功后不再提供退换。请收到后立即检查，如有问题及时联系店主。使用交付的账号及验证码网址登录；请使用稳定的美国或加拿大网络环境，避免频繁更换网络和设备。请先稳定使用 7 天，再考虑修改邮箱、密码或其他账号资料。`;
const muse274Guide = `1. 复制全部卡密，不要遗漏。
2. 打开 https://dongvanfb.net/read_mail_box/，粘贴全部卡密，点击 Read Inbox。
3. 复制页面左下角显示的邮箱。
4. 打开 https://muse.ai/，输入该邮箱并发送验证码。
5. 返回邮箱读取页面，找到并复制验证码，再回到 Muse 输入验证码登录。
建议收到后 1 小时内首次登录检查；使用稳定的美国或加拿大网络环境，建议稳定使用 7 天后再修改账号资料。如有问题请联系店主。`;
const visaTopupGuide = `GPT Plus 正规代充：为自己的账号充值，不是成品账号。账号必须处于 Free 免费版，不能覆盖 Go、Plus 或 Pro 等已有订阅。请按照以下卡密附带的兑换教程操作。供货商说明充值成功后提供 30 天订阅质保，封号不在质保范围；如有问题请联系店主。`;
const philippinesSupplierGuide = `菲律宾渠道 GPT Plus 代充，账号须为 Free 状态，不能覆盖已有订阅。订阅异常掉落或失效（非账号自身原因）时，请联系店主并提供订单信息，按供货商售后规则处理。封号或账号风控问题不在该供货商售后范围内。`;
const halfPriceTopupGuide = `本商品为菲律宾渠道 Plus 一个月半价代充，使用前请先确认账号有半价资格。\n账号须为 Free 状态，不能覆盖已有订阅。新号及老号均可使用，具体以账号资格为准。\n可参考资格查询文档：https://docs.qq.com/doc/DY2plWm9pdVhXb0Fs\n供货商说明提供 30 天订阅质保；封号不在其质保范围。请保留订单信息，遇到问题及时联系店主。`;
// Historical purchase IDs are query-only. Never quote this source for a new order.
const legacyToken300 = { goodsNo: "G47298847" };
const legacyToken300Guide = `Muse Token 300 亿自助兑换（可分次使用）
1. 打开兑换页面 https://boost.ppure.cc/ ，输入本邮件中的兑换码。
2. 填写要充值的 Muse 账号的 6 位大写邀请码，核对无误后提交兑换。
3. 等待系统处理，在兑换页面的订单记录中查看充值结果。

每份为 10 亿 Token，共 30 份。新号${newInviteLimit}。老号${oldInviteLimit}。请先确认账号剩余额度，再选择本次充值份数。
请妥善保管兑换码。如遇充值失败或未到账，请联系店主核查。`;
function isMuseToken300(order: Pick<Row, "product" | "title">) {
  return order.product === "muse-token" && order.title === "Muse Token · 300亿 Token";
}
function inventoryProducts(order: Pick<Row, "product" | "supplierPlan">): string[] {
  if (order.product === "muse-token") return [];
  if (order.product === "muse") return [order.supplierPlan === "museWarranty" ? "muse-7day" : order.supplierPlan === "museBasic" ? "muse-basic-66668406" : "muse", ...(order.supplierPlan === "museBasic" ? ["muse-basic-43844575"] : [])];
  const plan=GPT_SUPPLIER_PRODUCTS[order.supplierPlan as keyof typeof GPT_SUPPLIER_PRODUCTS];
  return plan ? [plan.goodsNo,...(order.supplierPlan ? SUPPLIER_BACKUPS[order.supplierPlan] || [] : [])].map(no=>`gpt:${no}`) : [];
}
function inventoryGoodsNo(product: string): string {
  if (product.startsWith("gpt:")) return product.slice(4);
  if (product === "muse-7day") return MUSE_ACCOUNT_SUPPLIER.goodsNo;
  if (product === "muse-basic-66668406") return "G66668406";
  if (product === "muse-basic-43844575") return "G43844575";
  return "";
}
async function fulfillmentInventoryProducts(env: Env, order: Row): Promise<string[]> {
  const products=await eligibleInventoryProducts(env,order);
  const eligible=products;
  const costs=await Promise.all(eligible.map(async (product,index) => {
    const item=await env.DB.prepare("SELECT costCents FROM current_inventory WHERE product=? AND orderId IS NULL AND batchOrderId IS NULL ORDER BY costCents IS NULL,costCents,createdAt,id LIMIT 1").bind(product).first<{costCents:number|null}>();
    return {product,index,cost:item?.costCents ?? null};
  }));
  costs.sort((a,b) => (a.cost ?? Infinity)-(b.cost ?? Infinity) || a.index-b.index);
  return costs.map(item=>item.product);
}

// Opaque inventory numbers only. Reserve a whole order or nothing in the payment transaction.
function reservePlus(env:Env,id:string) {
  return env.DB.prepare(`WITH target AS (
    SELECT quantity FROM orders WHERE id=?1 AND product='gpt' AND supplierPlan='vietnamPlus30'
      AND status='processing' AND paidAt IS NOT NULL AND quantity>0
      AND (SELECT enabled FROM plus_stock_settings WHERE id=1)=1
      AND NOT EXISTS(SELECT 1 FROM plus_stock WHERE orderId=?1)
      AND NOT EXISTS(SELECT 1 FROM delivery_emails WHERE orderId=?1)
      AND NOT EXISTS(SELECT 1 FROM supplier_fulfillment WHERE orderId=?1)
  ), candidates AS MATERIALIZED (
    SELECT id FROM plus_stock WHERE orderId IS NULL ORDER BY id LIMIT COALESCE((SELECT quantity FROM target),0)
  )
  UPDATE plus_stock SET orderId=?1 WHERE id IN (SELECT id FROM candidates)
    AND (SELECT COUNT(*) FROM candidates)=(SELECT quantity FROM target)`).bind(id);
}

function releasePlus(env:Env,id:string) {
  return env.DB.prepare("UPDATE plus_stock SET orderId=NULL WHERE orderId=? AND usedAt IS NULL").bind(id);
}

async function plusStock(env:Env,request:Request,owner:boolean) {
  const input = request.method==="POST" ? await body(request) : null;
  const id=str(input?.id ?? new URL(request.url).searchParams.get("id"),64);
  if (!owner && (!id || input)) throw new HttpError(403,"仅店主可管理备货");
  if(input){
    if(input.action==="toggle" && typeof input.enabled==="boolean"){
      await env.DB.prepare("UPDATE plus_stock_settings SET enabled=? WHERE id=1").bind(+input.enabled).run();
    } else if(input.action==="add"){
      const count=Number(input.count),cost=Number(input.cost),batch=str(input.batch,36);
      if(!Number.isInteger(input.count)||count<1||count>500||!Number.isInteger(input.cost)||cost<0||cost>1000000||!/^([a-f0-9]{8}-)([a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(batch))
        throw new HttpError(400,"请核对数量和单份成本");
      await env.DB.prepare(`WITH RECURSIVE seq(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM seq WHERE n<?)
        INSERT INTO plus_stock(batch,position,cost,createdAt)
        SELECT ?,n,?,? FROM seq WHERE NOT EXISTS(SELECT 1 FROM plus_stock WHERE batch=?)`)
        .bind(count,batch,cost,Date.now(),batch).run();
    } else if(input.action==="reserve" && id){
      await reservePlus(env,id).run();
    } else if(input.action==="release" && id){
      const result=await env.DB.prepare(`UPDATE plus_stock SET orderId=NULL WHERE orderId=?1 AND usedAt IS NULL
        AND NOT EXISTS(SELECT 1 FROM delivery_emails WHERE orderId=?1)`).bind(id).run();
      if(!result.meta.changes) throw new HttpError(409,"预留已变更或邮件已进入发送流程，请先核查");
    } else throw new HttpError(400,"备货操作无效");
  }
  const summary=await env.DB.prepare(`SELECT (SELECT enabled FROM plus_stock_settings WHERE id=1) AS enabled,
    COUNT(*) FILTER(WHERE orderId IS NULL) AS available,
    COUNT(*) FILTER(WHERE orderId IS NOT NULL AND usedAt IS NULL) AS reserved, COUNT(usedAt) AS used FROM plus_stock`).first();
  const rows=id
    ? await env.DB.prepare("SELECT id,cost FROM plus_stock WHERE orderId=? AND usedAt IS NULL ORDER BY id").bind(id).all()
    : await env.DB.prepare(`SELECT s.id,s.cost,s.createdAt,s.usedAt,s.extra,o.code FROM plus_stock s LEFT JOIN orders o ON o.id=s.orderId
        ORDER BY (s.orderId IS NOT NULL AND s.usedAt IS NULL) DESC,s.id DESC LIMIT 500`).all();
  if(input?.action==="reserve" && !rows.results.length) throw new HttpError(409,"未能整单预留，请核对库存、开关和订单状态");
  const range=input?.action==="add" ? await env.DB.prepare("SELECT MIN(id) AS firstId,MAX(id) AS lastId FROM plus_stock WHERE batch=?").bind(input.batch).first() : null;
  return json({...summary,...range,items:rows.results});
}

async function manualTemplate(env: Env) {
  const row = await env.DB.prepare("SELECT title,blocks,updatedAt FROM tutorials WHERE id='gpt-manual'")
    .first<{title:string; blocks:string; updatedAt:number}>();
  if (!row) return null;
  const { enabled, blocks } = JSON.parse(row.blocks);
  return { title: row.title, updatedAt: row.updatedAt, enabled: enabled === true, blocks: validateTutorial(blocks) };
}

async function saveManualTemplate(env: Env, input: Record<string,unknown>) {
  const current = await manualTemplate(env);
  const conflict = () => new HttpError(409, "模板已更改，请刷新后重试");
  if ((current?.updatedAt ?? null) !== input.updatedAt) throw conflict();
  if (input.action === "delete" && current) {
    const result = await env.DB.prepare("DELETE FROM tutorials WHERE id='gpt-manual' AND updatedAt=?").bind(current.updatedAt).run();
    if (!result.meta.changes) throw conflict();
    return json({template:null});
  }
  const title = str(input.title,100), blocks = validateTutorial(input.blocks);
  if (!title || !blocks.length || typeof input.enabled !== "boolean") throw new HttpError(400,"请填写模板标题和至少一段内容");
  const copy = [title,...blocks.map(b=>b.type==="text"?b.content:b.caption)].join("\n");
  // Check one field at a time. Empty labels and divider lines are common in instructions.
  const sensitive = copy.split(/\r?\n/).some(line => {
    const field = /(?:密码|卡密|验证码|2fa(?:\s*密钥)?|收件链接)\s*[:：]\s*(.*)$/i.exec(line)?.[1]?.trim();
    if (field && !/^(?:[-_—…]+|待填(?:写)?|[【\[<{]待填(?:写)?[】\]>}])$/.test(field)) return true;
    return /\S----\S|[\w.+-]+@[\w.-]+\.[a-z]+|[?&](?:key|token)=|\b[A-Z2-7]{24,}\b/i.test(line);
  });
  if (sensitive) throw new HttpError(400,"请将专属信息留空，只保存字段名称和通用说明");
  const updatedAt = Math.max(Date.now(), (current?.updatedAt ?? 0)+1);
  const data = JSON.stringify({enabled:input.enabled,blocks});
  const result = current
    ? await env.DB.prepare("UPDATE tutorials SET title=?,blocks=?,updatedAt=? WHERE id='gpt-manual' AND updatedAt=?").bind(title,data,updatedAt,current.updatedAt).run()
    : await env.DB.prepare("INSERT OR IGNORE INTO tutorials(id,title,blocks,updatedAt) VALUES('gpt-manual',?,?,?)").bind(title,data,updatedAt).run();
  if (!result.meta.changes) throw conflict();
  return json({template:{title,blocks,updatedAt,enabled:input.enabled}});
}

async function sendManualDelivery(env: Env, input: Record<string, unknown>, ctx?: ExecutionContextLike, owner = false) {
  const id = str(input.id, 64), card = str(input.card, 4000);
  const order = await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(id).first<Row>();
  if (!order) throw new HttpError(404, "未找到可邮件交付的订单");
  if (order.product === "partner") throw new HttpError(409,"合伙人资格无需手动发货");
  if (isToken30(order)) throw new HttpError(409, "30 亿兑换码请从专用库存发货");
  if (!order.paidAt || !["processing", "complete"].includes(order.status)) throw new HttpError(409, "请先核实收款");
  const recipient = order.product === "muse-token" ? order.contactEmail : order.target;
  if (!recipient || !validDeliveryAddress(recipient)) throw new HttpError(409, "收件邮箱格式有误，请先修正邮箱。");
  if (input.retryAttempt && (!owner || input.recipient !== recipient || order.status !== "processing"))
    throw new HttpError(409, "请店主刷新订单，重新核对收件人。");
  const freeText = input.freeText === true && !input.goodsNo;
  const resend = order.status === "complete";
  if (resend && input.confirmResend !== true) throw new HttpError(409,"请确认这是给已交付订单补发邮件");
  if (!resend && !card) throw new HttpError(400,"请填写交付内容");
  const basicMuse = order.product === "muse" && order.supplierPlan === "museBasic";
  const resellerProduct = !freeText && order.supplierProvider === "leadxus" ? await activeProduct(env, order.supplierPlan) : undefined;
  let instructions = basicMuse && input.includeTutorial !== false ? museBasicLoginGuide : "";
  if (order.supplierPlan === muse310.id && !resend) {
    instructions = muse310.guide;
  } else if (order.supplierPlan === museOld.id && !resend) {
    instructions = `${museOld.guide}\n${oldInviteLimit}。`;
  } else if (freeText && order.product !== "muse" && !resend) {
    instructions = str(input.instructions, 2000);
  } else if (resellerProduct && !resend) {
    if (order.product === "gpt" && input.goodsNo !== resellerProduct.id) throw new HttpError(400, "请选择订单对应的货源");
    instructions = resellerProduct.instructions;
  } else if (order.product === "gpt" && !resend) {
    const goodsNo = str(input.goodsNo, 30);
    if (order.supplierPlan?.startsWith("custom:")) { if (goodsNo !== (order.customGoodsNo || "手工交付")) throw new HttpError(400,"请选择订单对应的货源"); instructions=order.customInstructions || str(input.instructions,2000); } else {
    if (!inventoryProducts(order).includes(`gpt:${goodsNo}`)) throw new HttpError(400, "请选择此商品对应的实际采购货源");
    instructions = goodsNo === "G88230690" ? gmailBackupGuide : goodsNo === "G30430004" ? gmailAccountGuide : goodsNo === "G82369242" ? vietnamPlusGuide : goodsNo === "G94215456" ? plus15NewGuide : goodsNo === "G39595340" ? plusAccountGuide : goodsNo === "G42078548" ? freeAccountGuide : goodsNo === "G95786160" ? newQualificationGuide : goodsNo === "G63757710" ? supplier637Guide : goodsNo === "G88655555" ? qualificationGuide : str(input.instructions, 2000); }
    if (!instructions) throw new HttpError(400, "请填写该货源的使用或兑换说明，不能使用其他商品的教程");
  }
  if (!hasEmailConfig(env)) throw new HttpError(503, "邮件服务尚未配置");
  const ids = input.fileIds ?? [];
  if (!Array.isArray(ids) || ids.length > 4 || ids.some(value => typeof value !== "string" || !/^[a-f0-9-]{36}$/.test(value)) || new Set(ids).size !== ids.length) throw new HttpError(400, "附件选择无效");
  const files: DeliveryFile[] = [];
  for (const fileId of ids) {
    const file = await env.DB.prepare("SELECT * FROM delivery_files WHERE id=? AND orderId=?").bind(fileId, order.id).first<DeliveryFile>();
    if (!file || file.uploadedBytes !== file.size) throw new HttpError(400, "附件尚未上传完成");
    files.push(file);
  }
  if (resend && !card && !files.length && !(order.product === "muse" && input.includeTutorial !== false)) throw new HttpError(400,"请填写教程或选择附件后再发送");
  if (files.reduce((sum, file) => sum + file.size, 0) > maxMailBytes) throw new HttpError(413, "单封邮件附件合计不能超过 20 MB");
  if (files.length && !await hasAttachmentDelivery(env)) throw new HttpError(503, "请先更新 Google 邮件脚本，才能发送附件");
  let selectedTemplate = null;
  if (input.templateVersion != null) {
    if (order.product !== "gpt" || resend || !freeText) throw new HttpError(400,"快捷模板仅用于 GPT 首次手动发货");
    selectedTemplate = await manualTemplate(env);
    if (!selectedTemplate?.enabled || selectedTemplate.updatedAt !== input.templateVersion)
      throw new HttpError(409,"模板已修改或停用，请重新打开手动发货核对");
  }
  const tutorial = order.product !== "muse" || order.supplierPlan === muse310.id || basicMuse || resellerProduct || input.includeTutorial === false ? null : await env.DB.prepare("SELECT title,blocks FROM tutorials WHERE id='muse-account'").first<{ title: string; blocks: string }>();
  const blocks = selectedTemplate?.blocks ?? (tutorial ? validateTutorial(JSON.parse(tutorial.blocks)) : []);
  const guide = selectedTemplate ?? tutorial;
  const tutorialHtml = blocks.map(block => block.type === "text"
    ? `<p style="white-space:pre-wrap">${escapeHtml(block.content)}</p>`
    : `<figure style="margin:18px 0"><img src="${block.url}" alt="${escapeHtml(block.caption || "教程图片")}" style="max-width:100%;height:auto;border-radius:8px"><figcaption>${escapeHtml(block.caption)}</figcaption></figure>`).join("");
  const tutorialText = blocks.map(block => block.type === "text" ? block.content : `${block.caption || "教程图片"}：${block.url}`).join("\n\n");
  const support=await emailSupport(env,order.id);
  const { html, text } = deliveryEmail({ support, title: order.title, code: order.code, card: card || "请查看下方教程或附件。", includeMuseRebindGuide: order.product === "muse", preserveCard: freeText || order.supplierPlan === muse310.id || order.quantity > 1, instructions: [order.quantity > 1 ? `本单共 ${order.quantity} 份。` : "", support ? instructions.replaceAll("联系店主","联系售后") : instructions].filter(Boolean).join("\n"), extraHtml: guide && blocks.length ? `<h3>${escapeHtml(guide.title)}</h3>${tutorialHtml}` : "", extraText: guide && blocks.length ? `${guide.title}\n${tutorialText}` : "" });
  const previous = await env.DB.prepare("SELECT status FROM delivery_emails WHERE orderId=?").bind(order.id).first<{ status: string }>();
  const plus = !resend && order.supplierPlan==="vietnamPlus30";
  const reserved = plus ? (await env.DB.prepare("SELECT id,cost FROM plus_stock WHERE orderId=? AND usedAt IS NULL ORDER BY id")
    .bind(id).all<{id:number;cost:number}>()).results : [];
  const stockIds = reserved.map(item=>item.id).join(",");
  const extra = Number(input.extraCost);
  const total = reserved.reduce((sum,item)=>sum+item.cost,0)+extra;
  if (plus && stockIds !== (input.stockIds ?? "")) throw new HttpError(409,"预留编号已变化，请重新打开订单核对");
  if (reserved.length && (reserved.length!==order.quantity || !Number.isSafeInteger(input.extraCost) || extra<0 || total>100000000))
    throw new HttpError(400,"请核对预留份数并填写本单代充总成本");
  const claimed = input.retryAttempt
    ? await env.DB.prepare(`UPDATE delivery_emails SET status='sending',createdAt=? WHERE orderId=? AND status='retry'
        AND ?=(SELECT id FROM delivery_history WHERE orderId=? AND state='not_sent' ORDER BY rowid DESC LIMIT 1)
        AND EXISTS (SELECT 1 FROM orders WHERE id=? AND status='processing' AND paidAt IS NOT NULL
          AND CASE WHEN product='muse-token' THEN contactEmail ELSE target END=?)
        AND NOT EXISTS (SELECT 1 FROM supplier_fulfillment WHERE orderId=?)
        AND (?=0 OR COALESCE((SELECT group_concat(id,',') FROM
          (SELECT id FROM plus_stock WHERE orderId=? AND usedAt IS NULL ORDER BY id)),'')=?)`)
        .bind(Date.now(),id,str(input.retryAttempt,64),id,id,recipient,id,+plus,id,stockIds).run()
    : resend && previous
    ? await env.DB.prepare("UPDATE delivery_emails SET status='sending' WHERE orderId=? AND status IN ('sent','external','unknown')").bind(order.id).run()
    : resend
      ? await env.DB.prepare("INSERT OR IGNORE INTO delivery_emails(orderId,status,createdAt) VALUES(?,'sending',?)").bind(order.id, Date.now()).run()
      : await env.DB.prepare(`INSERT OR IGNORE INTO delivery_emails(orderId,status,createdAt)
          SELECT id,'sending',? FROM orders WHERE id=? AND status='processing'
          AND NOT EXISTS (SELECT 1 FROM supplier_fulfillment WHERE orderId=orders.id)
          AND (?=0 OR COALESCE((SELECT group_concat(id,',') FROM
            (SELECT id FROM plus_stock WHERE orderId=? AND usedAt IS NULL ORDER BY id)),'')=?)`)
            .bind(Date.now(), order.id,+plus,id,stockIds).run();
  if (!claimed.meta.changes) throw new HttpError(409, "已有采购、发货或待核查记录，请先核查订单和发件箱，勿重复发货");
  const historyId = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO delivery_history(id,orderId,text,state,createdAt) VALUES(?,?,?,'sending',?)").bind(historyId, order.id, text, Date.now()).run();
  try { await sendEmail(env, `delivery:${order.id}:${crypto.randomUUID()}`, `${order.title} · 订单 ${order.code}`, html, text, recipient, files, "buyer_delivery"); }
  catch {
    await env.DB.batch([
      env.DB.prepare("UPDATE delivery_history SET state='unknown' WHERE id=?").bind(historyId),
      env.DB.prepare("UPDATE delivery_emails SET status='unknown' WHERE orderId=? AND status='sending'").bind(order.id),
      env.DB.prepare("UPDATE orders SET updatedAt=? WHERE id=?").bind(Date.now(),id),
    ]);
    if (!resend && ctx) ctx.waitUntil(reconcileUnknownDelivery(env, order).catch(() => false));
    throw new HttpError(502, "发信结果待核查，请先查看已发送邮件，再决定是否重试。");
  }
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("UPDATE delivery_history SET state='sent' WHERE id=?").bind(historyId),
    env.DB.prepare("UPDATE delivery_emails SET status='sent',sentAt=?,sendCount=sendCount+1 WHERE orderId=? AND status='sending'").bind(now, order.id),
    env.DB.prepare("UPDATE orders SET status='complete',stockIssue=0,completedAt=COALESCE(completedAt,?),delivery=?,updatedAt=? WHERE id=? AND status IN ('processing','complete')").bind(now, JSON.stringify({ method: "email", sentAt: now }), now, order.id),
    env.DB.prepare("INSERT INTO audit(orderId,action,createdAt) VALUES(?,?,?)").bind(order.id, resend ? "email_redelivery" : "email_delivery", now),
    ...(reserved.length ? [
      env.DB.prepare("UPDATE plus_stock SET usedAt=?,extra=CASE WHEN id=? THEN ? END WHERE orderId=? AND usedAt IS NULL")
        .bind(now,reserved[0].id,extra,id),
      env.DB.prepare(`INSERT INTO order_procurement_cost(orderId,goodsNo,supplierName,costCents,source,updatedAt)
        VALUES(?,'vietnamPlus30','备货及代充',?,'manual',?)
        ON CONFLICT(orderId) DO UPDATE SET goodsNo=excluded.goodsNo,supplierName=excluded.supplierName,
        costCents=excluded.costCents,source=excluded.source,updatedAt=excluded.updatedAt
        WHERE order_procurement_cost.source NOT IN ('fixed','manual')`).bind(id,total,now),
    ] : []),
  ]);
  if (order.amountCents > 10000) {
    const completed = await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(order.id).first<Row>();
    if (completed) {
      const bonus = finishStandardPartnerBonus(env,completed,ctx);
      if (ctx) ctx.waitUntil(bonus); else await bonus;
    }
  }
  return json({ ok: true, sentAt: now, to: recipient, resent: resend || Boolean(previous) });
}

// Use the same guard in the workbench and at write time. A quote or a Plus
// reservation is reversible, a purchase or an attempted delivery is not.
const canCancelConfirmation = `status='processing' AND paidAt IS NOT NULL
  AND completedAt IS NULL AND delivery IS NULL AND COALESCE(reference,'') NOT LIKE 'vibepay:%'
  AND EXISTS (SELECT 1 FROM audit WHERE orderId=orders.id AND action='confirm' AND createdAt=orders.paidAt)
  AND NOT EXISTS (SELECT 1 FROM order_vibe_pay WHERE orderId=orders.id AND (confirmedAt IS NOT NULL OR decision='ALLOW'))
  AND NOT EXISTS (SELECT 1 FROM supplier_fulfillment WHERE orderId=orders.id)
  AND NOT EXISTS (SELECT 1 FROM purchase_reservations WHERE orderId=orders.id)
  AND NOT EXISTS (SELECT 1 FROM order_procurement_cost WHERE orderId=orders.id AND source NOT IN ('provisional','fixed'))
  AND NOT EXISTS (SELECT 1 FROM delivery_emails WHERE orderId=orders.id)
  AND NOT EXISTS (SELECT 1 FROM delivery_history WHERE orderId=orders.id AND state NOT IN ('contact_pending','contact_sent'))
  AND NOT EXISTS (SELECT 1 FROM plus_stock WHERE orderId=orders.id AND usedAt IS NOT NULL)
  AND NOT EXISTS (SELECT 1 FROM commission_controls WHERE orderId=orders.id AND state IN ('hold','refunded'))`;

async function cancelConfirmation(env: Env, input: Record<string, unknown>) {
  if (input.checked !== true || !Number.isSafeInteger(input.paidAt)) {
    throw new HttpError(400, "请核对账单并确认未到账、未交付");
  }
  const id = str(input.id, 64), now = Date.now();
  const [cancelled] = await env.DB.batch([
    env.DB.prepare(`UPDATE orders SET status='cancelled',paidAt=NULL,reference=NULL,stockIssue=0,
      expiresAt=MIN(expiresAt,?),updatedAt=? WHERE id=? AND paidAt=? AND ${canCancelConfirmation}`)
      .bind(now - 1, now, id, Number(input.paidAt)),
    env.DB.prepare("INSERT INTO audit(orderId,action,createdAt) SELECT ?,'cancel_confirmation',? WHERE changes()=1").bind(id, now),
    env.DB.prepare("UPDATE plus_stock SET orderId=NULL WHERE orderId=? AND usedAt IS NULL AND changes()=1").bind(id),
    ...reverseBonusStatements(env.DB,id,now),
  ]);
  if (!cancelled.meta.changes) throw new HttpError(409, "无法撤销核款。请刷新并核对到账、采购和发货记录。");
  return json({ ok: true });
}

async function updateAdminOrder(env: Env, input: Record<string, unknown>, ctx: ExecutionContextLike, requireStatus?: string) {
  const row = await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(str(input.id, 64)).first<Row>();
  if (!row) throw new HttpError(404, "订单不存在");
  if (row.product === "partner" && input.action !== "cancel") throw new HttpError(409,"合伙人订单仅通过支付宝核款并自动开通");
  if (requireStatus && (row.status !== requireStatus || (input.action === "complete" && row.product !== "muse-token"))) {
    throw new HttpError(409, "订单状态已变化，请重新查看。");
  }
  const now = Date.now(); let sql: string; let args: (string | number | null)[];
  if (input.action === "cancel") {
    if (!["pending","expired","reported"].includes(row.status) || row.paidAt) throw new HttpError(409,"只能取消尚未确认收款的订单，请刷新核查");
    sql="UPDATE orders SET status='cancelled',updatedAt=? WHERE id=? AND status IN ('pending','expired','reported') AND paidAt IS NULL"; args=[now,row.id];
    if (row.supplierPlan === geminiPro.id) {
      sql = sql.replace("updatedAt=?", "updatedAt=?,expiresAt=MIN(expiresAt,?)");
      args = [now, now - 1, row.id];
    }
  } else if (input.action === "confirm") {
    if (isToken30(row) && !requireStatus && input.confirmAutoCard !== true) throw new HttpError(400, "请确认到账并自动发卡");
    if (!["pending", "reported", "expired"].includes(row.status)) throw new HttpError(409, "订单状态已更新，请刷新");
    const reference = input.reference ? str(input.reference, 100) : null; if (reference && reference.length < 6) throw new HttpError(400, "支付交易单号格式不正确");
    sql = "UPDATE orders SET status='processing',paidAt=?,reference=?,updatedAt=? WHERE id=? AND status=? AND paidAt IS NULL";
    args = [now, reference, now, row.id, row.status];
    // A late receipt must compete for a free slot without displacing a newer checkout.
    if (row.christmasGift) {
      sql += " AND " + giftSlot;
      args.push(...slotArgs(now, row.id, row.target));
    }
    if (row.partnerGift) {
      sql += " AND " + partnerGiftSlot;
      args.push(...partnerGiftSlotArgs(now, row.id, row.target));
    }
    if (row.supplierPlan === geminiPro.id && row.amountCents - (row.paymentTailCents ?? 0) === geminiPro.earlyPriceCents * row.quantity) {
      sql = geminiOfferQuery + sql + " AND EXISTS (SELECT 1 FROM gemini_offer WHERE places>=?)";
      args = [now, row.id, ...args, row.quantity];
    }
  } else if (input.action === "complete") {
    if (!row.paidAt || row.status !== "processing") throw new HttpError(409, "请先核对并确认收款");
    if (row.supplierPlan === muse310.id) throw new HttpError(409, "请使用手动发货或确认已交付");
    if (row.product === "gpt") throw new HttpError(409, "GPT 订单请使用采购并发邮件按钮");
    if (isMuseToken300(row) || isToken30(row)) throw new HttpError(409, "兑换卡订单不能按邀请码充值完成，请核对发货记录");
    if (row.product === "muse-token") { const task = await env.DB.prepare("SELECT state FROM supplier_fulfillment WHERE orderId=?").bind(row.id).first<{state:string}>(); if (task && task.state !== "ready") throw new HttpError(409, "采购结果待核查，请先核查采购状态"); }
    let delivery: string | null = null;
    if (row.product === "muse") { const d = input.delivery as Record<string, unknown> | undefined; const email = str(d?.email, 254), password = str(d?.password, 256), codeUrl = str(d?.codeUrl, 1000); if (!email || !password || !/^https:\/\//.test(codeUrl)) throw new HttpError(400, "请填写交付账号、密码和 HTTPS 接码链接"); delivery = JSON.stringify({ email, password, codeUrl }); }
    if (input.checked !== true) throw new HttpError(400, "请确认已经完成充值或交付");
    sql = "UPDATE orders SET status='complete',completedAt=?,delivery=?,updatedAt=? WHERE id=? AND status=?" + (row.product === "muse-token" ? " AND NOT EXISTS (SELECT 1 FROM supplier_fulfillment WHERE orderId=orders.id AND state != 'ready')" : ""); args = [now, delivery, now, row.id, row.status];
  } else throw new HttpError(400, "操作无效");
  try {
    const result = await env.DB.batch([
      env.DB.prepare(sql).bind(...args),
      env.DB.prepare("INSERT INTO audit(orderId,action,createdAt) SELECT ?,?,? WHERE changes()=1").bind(row.id, String(input.action), now),
        ...(row.supplierPlan==="vietnamPlus30" && input.action==="confirm" ? [reservePlus(env,row.id)] : []),
    ]);
    if (!result[0].meta.changes && (row.christmasGift || row.partnerGift) && input.action === "confirm")
      throw new HttpError(409, "订单或圣诞名额已变化，请刷新核对。若为超时到账，请联系买家处理。");
    if (!result[0].meta.changes) throw new HttpError(409, row.supplierPlan === geminiPro.id && input.action === "confirm"
      ? "订单状态或早鸟名额已变化。若确已收款，请联系买家处理。"
      : "订单状态已更新，请刷新");
  } catch (error) { if (error instanceof HttpError) throw error; if (String(error).includes("UNIQUE")) throw new HttpError(409, "该支付交易单号已用于其他订单，请核对"); throw error; }
  if (input.action === "confirm" && isToken30(row)) {
    // The payment is already committed. Never turn a delivery failure into a second confirmation.
    try {
      if (!row.contactEmail || !hasEmailConfig(env) || !await hasBuyerDelivery(env))
        throw new HttpError(503, "请核对收件邮箱和买家邮件服务");
      const task = await reserveInventoryBatch(env,row,cardProduct(token30Key));
      await sendSupplierTask(env,row,row.contactEmail,task);
      return json({ok:true, message:"已核实收款，30 亿兑换码和兑换链接已自动发出。"});
    } catch {
      await env.DB.prepare("UPDATE orders SET stockIssue=1,updatedAt=? WHERE id=? AND status='processing'")
        .bind(Date.now(),row.id).run();
      return json({ok:true, message:"已核实收款，自动发卡未确认。请在工作台核对库存、发货记录和发件箱，勿重复发货。"});
    }
  }
  if (input.action === "confirm" && row.product !== "partner" && row.amountCents > 10000) {
    const confirmed = await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(row.id).first<Row>();
    if (confirmed) await finishStandardPartnerBonus(env,confirmed,ctx);
  }
  if (input.action === "complete" && row.product !== "partner" && row.amountCents > 10000) {
    const completed = await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(row.id).first<Row>();
    if (completed) await finishStandardPartnerBonus(env,completed,ctx);
  }
  return json({ ok: true });
}

type SupplierTask = { state: string; tradeNo: string | null; card: string | null; instruction: string | null };

function readSupplierTask(env: Env, id: string) {
  return env.DB.prepare("SELECT state,tradeNo,card,instruction FROM supplier_fulfillment WHERE orderId=?").bind(id).first<SupplierTask>();
}

const motherCard = {
  id: "422c95b8-aadb-4e1b-83ac-16132c9f884c",
  variantId: "3baf66a4-94ad-4212-93b5-e16e4cadf449",
  label: "Muse 30 次充值 CDK",
  instructions: muse310.guide,
};
const token300Key = "token:300亿 Token";
const token300Guide = `每张充值 CDK 可用 30 次，每次 10 亿 Token，共 300 亿 Token。
新号${newInviteLimit}。老号${oldInviteLimit}。
请打开对应的兑换链接，输入 CDK，按页面提示为自己的 Muse 账号充值。提交前请核对账号、剩余额度和充值次数。
请妥善保管兑换码，如遇充值失败或未到账，请联系店主核查。`;

function validMotherQuote(quote: {variantId:string; micros:string}, quantity: number) {
  return quote.variantId === motherCard.variantId && /^[1-9]\d{0,10}$/.test(quote.micros)
    && BigInt(quote.micros) <= BigInt(550000) * BigInt(quantity);
}

function parseMotherCard(raw: string, fallback: string | undefined, ...sources: unknown[]) {
  const text = raw.includes("<") ? cleanInstructions(raw) : raw;
  const urls = /https?:\/\/[^\s<>"'，。)）]+/gi;
  const cdk = text.replace(urls, "").replace(/(?:兑换链接|兑换地址|redeem url|link|url|CDK|code|卡密|兑换码)\s*[:：]/gi, "").trim()
    .replace(/^-{2,}|-{2,}$/g, "").trim();
  const links = new Set([text, ...sources.filter((x): x is string => typeof x === "string").map(cleanInstructions)]
    .flatMap(value => value.match(urls) ?? []));
  if (!links.size && /^[A-Za-z0-9]{24}$/.test(cdk)) {
    const configured = fallback?.trim();
    if (!configured) {
      throw new HttpError(409, "已收到充值卡，等待配置兑换网址。暂未发信，请勿重复采购。");
    }
    if (!/^https:\/\/[^\s<>"']+$/i.test(configured)) {
      throw new HttpError(409, "固定兑换网址无效，请核查配置，暂未发信。");
    }
    links.add(configured);
  }
  const redeemUrl = [...links][0];
  if (links.size !== 1 || !URL.canParse(redeemUrl) || new URL(redeemUrl).username || new URL(redeemUrl).password ||
      !/^[A-Za-z0-9_+.=/~-]{4,512}$/.test(cdk)) {
    throw new HttpError(409, "充值卡或兑换链接不完整，请核查原采购单，暂未发货。");
  }
  return { cdk, redeemUrl };
}

async function activeProduct(env: Env, plan: string | null) {
  if (plan==="museWarranty" && !upstreamOn(plan,(await supplyMap(env)).get(plan))) return undefined;
  return leadxusProduct(plan);
}

async function leadxusSource(env: Env, order: Row) {
  const key = env.LEADXUS_RESELLER_API_KEY, product = isMuseToken300(order) ? motherCard : await activeProduct(env, order.supplierPlan);
  if (!leadxusConfigured(key) || !product) throw new HttpError(503, "新货源接口尚未配置，请联系店主。");
  return { key, product };
}

async function quoteLeadxusOrder(env: Env, order: Row, key: string, productId: string) {
  const id = order.id;
  await requireUpstream(env,supplyKey(order.supplierPlan,order.title));
  try {
    const quote = await leadxusQuote(key, productId, order.quantity);
    if (productId === motherCard.id && !validMotherQuote(quote, order.quantity)) {
      throw new HttpError(409, "30 次充值卡规格已变化或每张超过 $0.55，未执行采购。");
    }
    if (Math.round(quote.total * 100) > order.amountCents) throw new HttpError(409, "货源成本高于订单总价，未执行采购。");
    return productId === motherCard.id ? { ...quote, supplierName: motherCard.label } : quote;
  } catch (error) {
    if (error instanceof LeadxusError && error.code === "PRODUCT_UNAVAILABLE") {
      await env.DB.prepare("UPDATE orders SET stockIssue=1 WHERE id=? AND status='processing'").bind(id).run();
      throw new HttpError(409, "Leadxus 暂未开放该商品或规格的采购，请在货源详情重新询价。本次未发起采购。");
    }
    if (error instanceof HttpError) throw error;
    if (error instanceof LeadxusError && error.code === "INVALID_QUANTITY") throw new HttpError(409, "货源当前不支持该采购数量，未执行采购。");
    const code = error instanceof LeadxusError ? `（${error.code}）` : "";
    throw new HttpError(502, `新货源暂未返回有效报价${code}，请重新询价。`);
  }
}

// Integer CNY cents or USD micros. Reserve the quote even if the network outcome is unknown.
async function reservePurchase(env: Env, id: string, currency: "CNY" | "USD", amount: number, source?: string, directPurchase = false) {
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new HttpError(409, "采购报价无效，请人工核查");
  // A newly arrived Gmail batch must prevent both a duplicate purchase and a stale budget hold.
  const reserve = env.DB.prepare(`
    INSERT INTO purchase_reservations(orderId,currency,amount,day)
    SELECT o.id,p.currency,?,date('now','+8 hours')
    FROM orders o JOIN purchase_policy p ON p.currency=?
    WHERE o.id=? AND o.status='processing' AND o.paidAt IS NOT NULL AND p.paused=0
      AND NOT EXISTS (SELECT 1 FROM delivery_emails WHERE orderId=o.id)
      AND (? != 'G88230690' OR (
        (?=1 OR NOT EXISTS (SELECT 1 FROM current_inventory WHERE product IN ('gpt:G88230690','gpt:G30430004') AND orderId IS NULL AND batchOrderId IS NULL))
        AND NOT EXISTS (SELECT 1 FROM supplier_fulfillment WHERE instruction='source:G88230690' AND state IN ('purchasing','awaiting','purchase_unknown'))
      ))
      AND (p.perOrder IS NULL OR ? <= p.perOrder)
      AND (p.daily IS NULL OR ? <= p.daily - (
        SELECT COALESCE(SUM(r.amount),0) FROM purchase_reservations r
        WHERE r.currency=p.currency AND r.day=date('now','+8 hours') AND r.orderId<>o.id))
    ON CONFLICT(orderId) DO UPDATE SET day=excluded.day
      WHERE currency=excluded.currency AND amount=excluded.amount AND day=excluded.day
  `).bind(amount,currency,id,source ?? "",Number(directPurchase),amount,amount);
  // D1 batches execute serially in one transaction. Only a successful reservation can claim the order.
  const [result,claimed] = source ? await env.DB.batch([
    reserve,
    env.DB.prepare(`INSERT OR IGNORE INTO supplier_fulfillment(orderId,state,instruction,updatedAt)
      SELECT ?,'purchasing',?,? WHERE changes()=1`).bind(id,`source:${source}`,Date.now()),
  ]) : [await reserve.run()];
  if (source === "G88230690" && !result.meta.changes) {
    const busy = await env.DB.prepare(`SELECT 1 FROM current_inventory WHERE ?=0 AND product IN ('gpt:G88230690','gpt:G30430004') AND orderId IS NULL AND batchOrderId IS NULL
      UNION ALL SELECT 1 FROM supplier_fulfillment WHERE instruction='source:G88230690' AND state IN ('purchasing','awaiting','purchase_unknown') LIMIT 1`).bind(Number(directPurchase)).first();
    if (busy) throw new HttpError(409,"Gmail 库存或批购状态已变化，请重新确认，未执行采购。");
  }
  if (result.meta.changes && claimed && !claimed.meta.changes) throw new HttpError(409,"该订单采购正在处理中，请先核查采购记录，勿重复采购");
  if (!result.meta.changes) {
    await noteIncident(env, "purchase");
    throw new HttpError(409, "采购已暂停、超出预算或订单需复核，请人工核查，勿重复采购");
  }
}

async function fulfillLeadxus(env: Env, order: Row, input: Record<string, unknown>): Promise<SupplierTask> {
  const { key, product } = await leadxusSource(env, order);
  const id = order.id;
  let task = await readSupplierTask(env, id);
  const limited = order.supplierPlan === muse310.id;
  const topup = isMuseToken300(order);
  const usesCdk = limited || topup;
  const instructions = topup ? token300Guide : product.instructions;
  if (task?.state === "ready") {
    if (limited && !task.tradeNo) throw new HttpError(409, "旧版订单请先核查配卡记录");
    return task;
  }
  let reviewed: { productId?: string; variantId: string; micros: string };
  if (!task) {
    if (await env.DB.prepare("SELECT orderId FROM delivery_emails WHERE orderId=?").bind(id).first()) {
      throw new HttpError(409, "已有邮件交付记录，请先核查。");
    }
    const quote = await quoteLeadxusOrder(env, order, key, product.id);
    if (!limited && (input.expectedGoodsNo !== quote.goodsNo || input.expectedMicros !== quote.micros || input.expectedVariantId !== quote.variantId)) {
      throw new HttpError(409, "请重新确认货源和美元报价，未执行采购。");
    }
    await reservePurchase(env, id, "USD", Number(quote.micros));
    reviewed = { productId: product.id, variantId: quote.variantId, micros: quote.micros };
    const claimQuery = env.DB.prepare(`INSERT OR IGNORE INTO supplier_fulfillment(orderId,state,instruction,updatedAt)
      SELECT id,'awaiting',?,? FROM orders WHERE id=? AND status='processing' AND paidAt IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM delivery_emails WHERE orderId=orders.id)
      AND (?=0 OR (SELECT count(*) FROM current_inventory WHERE product='muse310' AND orderId IS NULL AND batchOrderId IS NULL)>=?)
    `).bind(JSON.stringify(reviewed), Date.now(), id, Number(limited), order.quantity);
    const [claim] = await env.DB.batch(limited ? [
      claimQuery,
      env.DB.prepare(`UPDATE inventory_cards SET batchOrderId=? WHERE changes()=1 AND id IN
        (SELECT id FROM current_inventory WHERE product='muse310' AND orderId IS NULL AND batchOrderId IS NULL
         ORDER BY createdAt,id LIMIT ?)`).bind(id,order.quantity),
    ] : topup ? [
      claimQuery,
      env.DB.prepare("UPDATE orders SET supplierProvider='leadxus' WHERE id=? AND changes()=1").bind(id),
    ] : [claimQuery]);
    if (!claim.meta.changes) throw new HttpError(409, "已有采购或发货记录，请刷新订单。");
    task = { state: "awaiting", tradeNo: null, card: null, instruction: JSON.stringify(reviewed) };
  } else {
    if (task.state !== "awaiting" || !task.instruction) throw new HttpError(409, "采购或邮件结果待核查，请查看订单记录。");
    try { reviewed = JSON.parse(task.instruction) as typeof reviewed; }
    catch { throw new HttpError(409, "采购来源待核查，请核对原单，勿重复采购。"); }
  }
  if (usesCdk && (reviewed?.productId !== motherCard.id || !validMotherQuote(reviewed, order.quantity))) {
    throw new HttpError(409, "原采购记录与 30 次充值卡规格不符，请核查原单。");
  }

  const accounts = limited ? (await env.DB.prepare(
    "SELECT id,card,guideExpired FROM guided_inventory WHERE product='muse310' AND batchOrderId=? ORDER BY createdAt,id"
  ).bind(id).all<{id:string;card:string;guideExpired:number}>()).results : [];
  if (accounts.some(a=>a.guideExpired)) throw new HttpError(409,"该批次教程已过期，请在商品页更新后重试，未重复采购");
  if (limited && (accounts.length !== order.quantity ||
      accounts.some(a => !/^[^\s@]+@[^\s@]+----https?:\/\/\S+$/.test(a.card)))) {
    throw new HttpError(409, "绝版号库存记录异常，请核查后再采购");
  }
  const reviewedProductId = reviewed.productId ?? (order.supplierPlan === "vietnamPlus30" ? previousPlusProductId : product.id);
  let tradeNo = task.tradeNo;
  if (!tradeNo) {
    // After a timeout the same reference and body are replayed, never a new charge.
    const current = await quoteLeadxusOrder(env, order, key, reviewedProductId);
    if (current.micros !== reviewed.micros || current.variantId !== reviewed.variantId) {
      throw new HttpError(409, "货源报价或规格已变化，请先核查已有采购记录。");
    }
    await requireUpstream(env,supplyKey(order.supplierPlan,order.title));
    await reservePurchase(env, id, "USD", Number(current.micros));
    const lock = await env.DB.prepare("UPDATE supplier_fulfillment SET state='purchasing',updatedAt=? WHERE orderId=? AND state='awaiting' AND tradeNo IS NULL").bind(Date.now(),id).run();
    if (!lock.meta.changes) throw new HttpError(409, "采购处理中，请刷新订单");
    let placed: Awaited<ReturnType<typeof placeLeadxusOrder>>;
    try {
      placed = await placeLeadxusOrder(key, reviewedProductId, reviewed.variantId, id, order.quantity);
    } catch (error) {
      await env.DB.prepare("UPDATE supplier_fulfillment SET state='awaiting',updatedAt=? WHERE orderId=? AND state='purchasing' AND tradeNo IS NULL").bind(Date.now(),id).run();
      const code = error instanceof LeadxusError ? error.code : "";
      if (code === "INSUFFICIENT_BALANCE") throw new HttpError(409, "货源钱包余额不足，请补充后重试。");
      if (code === "PRODUCT_UNAVAILABLE") {
        await env.DB.prepare("UPDATE orders SET stockIssue=1 WHERE id=? AND status='processing'").bind(id).run();
        throw new HttpError(409, "指定货源暂时缺货，可以补货后重试。");
      }
      if (code === "INSUFFICIENT_PERMISSIONS" || code === "INVALID_API_KEY") throw new HttpError(503, "请检查货源的正式采购权限。");
      throw new HttpError(502, "采购未确认，重试会使用同一个采购订单号。");
    }
    if (!placed.order_id || placed.client_order_id !== id || placed.product?.id !== reviewedProductId ||
        placed.product?.variant_id !== reviewed.variantId || placed.quantity !== order.quantity) {
      await env.DB.prepare("UPDATE supplier_fulfillment SET state='purchase_unknown',updatedAt=? WHERE orderId=? AND state='purchasing' AND tradeNo IS NULL").bind(Date.now(), id).run();
      throw new HttpError(502, "货源订单信息不匹配，请人工核查。");
    }
    tradeNo = placed.order_id;
    await env.DB.prepare("UPDATE supplier_fulfillment SET state='awaiting',tradeNo=?,updatedAt=? WHERE orderId=? AND state='purchasing' AND tradeNo IS NULL").bind(tradeNo, Date.now(), id).run();
  }

  let purchase: Awaited<ReturnType<typeof readLeadxusOrder>>;
  try {
    purchase = await readLeadxusOrder(key, tradeNo);
  } catch {
    throw new HttpError(502, "暂未查到采购结果，请稍后查询，系统不会重复采购。");
  }
  if (purchase.order_id !== tradeNo || purchase.client_order_id !== id || purchase.product?.id !== reviewedProductId ||
      purchase.product?.variant_id !== reviewed.variantId || purchase.quantity !== order.quantity ||
      ["failed", "cancelled", "refunded"].includes(purchase.status)) {
    await env.DB.prepare("UPDATE supplier_fulfillment SET state='purchase_unknown',updatedAt=? WHERE orderId=? AND state='awaiting' AND tradeNo=?").bind(Date.now(), id, tradeNo).run();
    throw new HttpError(409, "货源订单异常或已退款，请在货源后台核查后处理。");
  }
  if (purchase.status !== "completed") throw new HttpError(409, "货源正在处理，请稍后继续查询。");
  const cards = purchase.delivery?.items?.map(item => typeof item.credentials === "string" ? item.credentials.trim() : "") || [];
  if (cards.length !== order.quantity || cards.some(card => !card) || new Set(cards).size !== cards.length) throw new HttpError(409, "货源尚未返回完整卡密，请稍后查询。");
  const cdks = usesCdk ? cards.map((raw, index) => {
    const item = purchase.delivery?.items?.[index];
    return parseMotherCard(raw, env.MUSE310_REDEEM_URL, item?.redeem_url, item?.instructions,
      purchase.delivery?.redeem_url, purchase.delivery?.instructions);
  }) : [];
  if (usesCdk && new Set(cdks.map(item => item.cdk)).size !== order.quantity) {
    throw new HttpError(409, "充值卡重复，请核查原采购单");
  }
  const card = usesCdk ? cdks.map(({cdk,redeemUrl}, index) => {
    const details = [`充值 CDK（30 次）：${cdk}`, `兑换链接：${redeemUrl}`];
    if (topup) return [`第 ${index+1} 份 · 300 亿 Token`, ...details].join("\n");
    const account = accounts[index].card;
    const split = account.indexOf("----");
    return [
      `第 ${index+1} 份 · 绝版号`, `Muse 登录账号：${account.slice(0,split)}`,
      `邮箱验证码获取地址：${account.slice(split+4)}`, ...details,
    ].join("\n");
  }).join("\n\n") : cards.join("\n\n");
  const fingerprints = await Promise.all(cdks.map(item=>hash(item.cdk)));
  let costCents: number | null = null;
  try { costCents = leadxusCostCents(purchase.total_price.micros); } catch { /* Keep unknown cost for manual reconciliation. */ }
  const now = Date.now();
  // The guarded update and fingerprint writes share one D1 transaction. Also check
  // historical limited-account pairings created before the shared CDK registry.
  const save = "UPDATE supplier_fulfillment SET state='ready',card=?,instruction=?,updatedAt=? WHERE orderId=? AND state='awaiting' AND tradeNo=?";
  const [saved] = await env.DB.batch([
    usesCdk ? env.DB.prepare(save + `
      AND NOT EXISTS (SELECT 1 FROM muse310_pairs WHERE cdk IN (SELECT value FROM json_each(?)))
      AND NOT EXISTS (SELECT 1 FROM muse_cdk_issues WHERE fingerprint IN (SELECT value FROM json_each(?)))`)
      .bind(card, instructions, now, id, tradeNo, JSON.stringify(cdks.map(item=>item.cdk)), JSON.stringify(fingerprints))
      : env.DB.prepare(save).bind(card, instructions, now, id, tradeNo),
    ...fingerprints.map(fingerprint=>env.DB.prepare(
      "INSERT INTO muse_cdk_issues(fingerprint,orderId) SELECT ?,? WHERE changes()=1").bind(fingerprint,id)),
    ...accounts.map((account,index) => env.DB.prepare(`INSERT INTO muse310_pairs(inventoryId,orderId,position,cdk,redeemUrl)
      SELECT ?,?,?,?,? WHERE changes()=1`).bind(account.id,id,index+1,cdks[index].cdk,cdks[index].redeemUrl)),
    env.DB.prepare("INSERT OR IGNORE INTO order_procurement_cost(orderId,goodsNo,supplierName,costCents,source,updatedAt) SELECT ?,?, 'Leadxus',?, 'supplier',? WHERE changes()=1"+replaceProvisional)
      .bind(id, reviewedProductId, costCents, now),
    env.DB.prepare("UPDATE orders SET stockIssue=0 WHERE id=? AND status='processing'").bind(id),
  ]);
  if (!saved.meta.changes) throw new HttpError(409, usesCdk ? "充值卡已分配或订单已处理，请核查原单，勿重复采购。" : "订单正在处理，请刷新。");
  return { state: "ready", tradeNo, card, instruction: instructions };
}

function cardProduct(key: string) {
  if (key === muse310.id) return muse310.id;
  if (key === geminiPro.id) return geminiInventory;
  if (key === "mailCom") return "gpt:G24433963";
  return "owner:" + key;
}

function catalogStockKeys(key: string) {
  const keys = [cardProduct(key)];
  if (key === "museWarranty") keys.push("muse-7day");
  else if (key !== geminiPro.id && key !== muse310.id && !key.startsWith("custom:") && !key.startsWith("token:")) {
    keys.push(...inventoryProducts({product:"gpt",supplierPlan:key}));
  }
  return [...new Set(keys)];
}

async function stockTemplate(env: Env, key: string) {
  if (key === token30Key) return "每张兑换码含 30 亿 Token。打开对应的兑换链接，输入兑换码和 Muse 账号的 6 位大写邀请码，选择充值次数，核对后提交。可分给多个邀请码使用。新号累计上限 30 亿，老号 300 亿，请先核对剩余额度。充值结果请到兑换平台订单页查询。请妥善保管兑换码。";
  if (key === museOld.id) return museOld.guide;
  if (key === muse310.id) return muse310.guide;
  if (key === geminiPro.id) return "请使用对应的兑换地址，按页面提示在自己的 Google 账号中兑换。请勿向他人提供密码、验证码或备用代码。";
  if (key === "mailCom") return "请使用邮件中的邮箱和密码在 https://www.mail.com/ 登录。";
  if (key.startsWith("custom:")) {
    const custom = await env.DB.prepare("SELECT instructions FROM custom_products WHERE id=? AND active=1").bind(key.slice(7)).first<{instructions:string}>();
    if (custom) return custom.instructions;
  }
  if (tokenPlans.some(p=>"token:"+p.label===key)) return "";
  if (key === "museWarranty" || key === codexPhone.id || activeGptProducts().some(([k])=>k===key)) {
    return leadxusProduct(key)?.instructions || "";
  }
  throw new HttpError(400,"请选择在售商品");
}

async function deleteStockCards(env: Env, request: Request) {
  const { product, tradeNo, ids } = await body(request, 64000);
  if (typeof product !== "string" || !product || typeof tradeNo !== "string" ||
      !Array.isArray(ids) || !ids.length || ids.length > 500 || new Set(ids).size !== ids.length ||
      ids.some(id=>typeof id!=="string" || !id || id.length>100)) {
    throw new HttpError(400,"请选择同一批次的 1–500 份库存");
  }
  // Recheck the entire selection and outstanding order demand in the write statement.
  const tokenCard = product === cardProduct(token30Key);
  const plan = tokenCard ? token30Title : product === oldInventory ? museOld.id : muse310.id;
  const deleted = await env.DB.prepare(`WITH chosen AS MATERIALIZED (
    SELECT c.id,c.guideExpired FROM guided_inventory c
    WHERE c.product=? AND c.tradeNo=? AND c.id IN (SELECT value FROM json_each(?))
      AND c.orderId IS NULL AND c.batchOrderId IS NULL
      AND NOT EXISTS (SELECT 1 FROM supplier_fulfillment WHERE inventoryId=c.id)
      AND NOT EXISTS (SELECT 1 FROM muse310_pairs WHERE inventoryId=c.id)
  )
  DELETE FROM inventory_cards WHERE id IN (SELECT id FROM chosen)
    AND (SELECT COUNT(*) FROM chosen)=?
    AND (?=0 OR NOT EXISTS(SELECT 1 FROM chosen WHERE guideExpired=0) OR
      ${freeMuseStock(tokenCard)} >= (SELECT COUNT(*) FROM chosen WHERE guideExpired=0))
  `).bind(product,tradeNo,JSON.stringify(ids),ids.length,
    Number(tokenCard || product===oldInventory || product===muse310.id),product,plan,Date.now()).run();
  if (!deleted.meta.changes) throw new HttpError(409,"库存已变化或有订单占用，本次未删除。请重新查看库存。");
  return json({deleted:deleted.meta.changes});
}

async function manageStock(env: Env, request: Request) {
  const input = await body(request, 2500000);
  const key = str(input.key,150);
  const template = await stockTemplate(env,key);
  const keys = catalogStockKeys(key);
  if (input.action === "list") {
    const rows = await env.DB.prepare(`SELECT c.product,c.tradeNo,g.content,g.expiresOn,g.updatedAt,
      COUNT(*) AS quantity, SUM(CASE WHEN c.orderId IS NULL AND c.batchOrderId IS NULL THEN 0 ELSE 1 END) AS held
      FROM inventory_cards c LEFT JOIN inventory_guides g ON c.product=g.product AND c.tradeNo=g.tradeNo
      LEFT JOIN orders o ON o.id=COALESCE(c.orderId,c.batchOrderId)
      WHERE c.product IN (${keys.map(()=>"?").join(",")}) AND
        ((c.orderId IS NULL AND c.batchOrderId IS NULL) OR o.status='processing')
      GROUP BY c.product,c.tradeNo ORDER BY MAX(c.createdAt) DESC`).bind(...keys).all();
    return json({template, batches:rows.results},200,{"Cache-Control":"private, no-store"});
  }
  const content = typeof input.content==="string" ? input.content.trim() : "";
  if (!content || content.length>3000 || /<[^>]+>/.test(content)) throw new HttpError(400,"请填写 1–3000 字的纯文本教程，可包含使用链接");
  const expires = input.expiresOn || null;
  if (expires!==null && (typeof expires!=="string" || !/^\d{4}-\d\d-\d\d$/.test(expires) ||
    !Number.isFinite(Date.parse(expires)) || new Date(expires).toISOString().slice(0,10)!==expires ||
    Date.parse(expires+"T00:00:00+08:00")+86400000<=Date.now())) throw new HttpError(400,"教程到期日不能早于今天（北京时间）");
  const now = Date.now();
  if (input.action === "update") {
    const {product,tradeNo}=input;
    if (typeof product!=="string" || !keys.includes(product) || typeof tradeNo!=="string") throw new HttpError(400,"批次与商品不匹配");
    const saved = await env.DB.prepare(`INSERT INTO inventory_guides(product,tradeNo,content,expiresOn,updatedAt)
      SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM inventory_cards WHERE product=? AND tradeNo=?)
      ON CONFLICT(product,tradeNo) DO UPDATE SET content=excluded.content,expiresOn=excluded.expiresOn,updatedAt=excluded.updatedAt
      WHERE inventory_guides.updatedAt=?`).bind(product,tradeNo,content,expires,now,product,tradeNo,Number(input.updatedAt)||0).run();
    if (!saved.meta.changes) throw new HttpError(409,"批次或教程已更改，请重新打开后再试");
    return json({ok:true});
  }
  if (input.action!=="import" || typeof input.cards!=="string") throw new HttpError(400,"请填写卡密");
  const {cards,count,error}=parseStockCards(key,input.cards);
  if (error || !cards.length) throw new HttpError(400,error || "请填写完整的卡密");
  const url = str(input.redeemUrl,500);
  const needsUrl = key===geminiPro.id || key===token30Key;
  if (needsUrl && (!URL.canParse(url) || new URL(url).protocol!=="https:" || new URL(url).username || new URL(url).password || cards.some(c=>c.length>256))) {
    throw new HttpError(400,"请填写 HTTPS 兑换网址，每张兑换码最多 256 字");
  }
  if (key===token30Key && (!/^https:\/\/[^\s<>"'\\]+$/.test(url) || cards.some(c=>/\s|https?:\/\//i.test(c))))
    throw new HttpError(400,"请每行只填一张兑换码，并单独填写本批次的 HTTPS 兑换链接");
  const product=cardProduct(key), tradeNo="IN-"+crypto.randomUUID();
  const cents=unitCost(input.unitCents);
  const entries=await Promise.all(cards.map(async card=>({
    id:crypto.randomUUID(),card,hash:await hash(card),
    email:isMuseAccount(key) ? card.slice(0,card.indexOf("----")).toLowerCase() : null,
  })));
  // Use bounded JSON parameters rather than one database query per credential.
  const inserts=[];
  for (let i=0;i<entries.length;i+=25) {
    inserts.push(env.DB.prepare(`INSERT OR IGNORE INTO inventory_cards
      (id,product,tradeNo,card,cardHash,instruction,createdAt,costCents)
      SELECT j.value->>'id',?,?,j.value->>'card',j.value->>'hash',?,?,?
      FROM json_each(?) j
      WHERE NOT EXISTS (SELECT 1 FROM supplier_fulfillment WHERE card=(j.value->>'card'))
      AND ((j.value->>'email') IS NULL OR NOT EXISTS (
        SELECT 1 FROM inventory_cards c WHERE c.product IN ('muse310','owner:museWarranty','owner:museOld','muse-7day')
        AND lower(substr(c.card,1,instr(c.card,'----')-1))=(j.value->>'email')
      ))`).bind(product,tradeNo,needsUrl?url:content,now,cents,JSON.stringify(entries.slice(i,i+25))));
  }
  const result = await env.DB.batch([...inserts,env.DB.prepare(`INSERT INTO inventory_guides(product,tradeNo,content,expiresOn,updatedAt)
    SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM inventory_cards WHERE product=? AND tradeNo=?)`).bind(product,tradeNo,content,expires,now,product,tradeNo)]);
  const added=result.slice(0,-1).reduce((n,r)=>n+r.meta.changes,0);
  return json({added,skipped:count-added});
}


function ownerStockKey(order: Row) {
  const key = order.product==="muse-token" ? "token:"+order.title.replace(/^Muse Token · /,"") : order.supplierPlan;
  return key && cardProduct(key).startsWith("owner:") ? cardProduct(key) : null;
}

async function previewOwnerStock(env: Env, order: Row) {
  const product = ownerStockKey(order);
  if (!order.paidAt || await readSupplierTask(env,order.id)) return null;
  if (!product) {
    if (!order.supplierPlan) return null;
    const counts=await env.DB.prepare("SELECT SUM(guideExpired) AS expired,COUNT(*) AS total FROM guided_inventory WHERE product=? AND orderId IS NULL AND batchOrderId IS NULL")
      .bind(cardProduct(order.supplierPlan)).first<{expired:number;total:number}>();
    if (counts?.expired && counts.total-counts.expired<order.quantity) throw new HttpError(409,"教程过期，请更新对应批次后发货");
    return null;
  }
  const stock = await env.DB.prepare("SELECT COUNT(*) AS total, SUM(guideExpired) AS expired FROM guided_inventory WHERE product IN (?,?) AND orderId IS NULL AND batchOrderId IS NULL")
    .bind(product,stockAlias(product)).first<{total:number;expired:number}>();
  if (!stock?.total) return null;
  if (stock.total-stock.expired < order.quantity) throw new HttpError(409,stock.expired ? "教程过期，已暂停该批次发货，请更新教程" : "可用卡密不足，请先补充库存");
  return json({inventory:true,goodsNo:product,supplierName:"本店手动入库",quantity:order.quantity});
}

async function reserveInventoryBatch(env: Env, order: Row, manual?: string, automatic = false): Promise<SupplierTask> {
  const gemini = order.supplierPlan === geminiPro.id;
  const product = manual ?? (gemini ? geminiInventory : "gpt:G24433963");
  const instructions = product === oldInventory ? museOld.guide
    : product === newInventory ? await stockTemplate(env,"museWarranty") : gemini
    ? "请使用卡密下方的兑换地址，按页面提示在自己的 Google 账号中兑换。请勿向他人提供 Google 账号密码、验证码或备用代码。"
    : product === "gpt:G24433963" ? await stockTemplate(env,"mailCom") : "";
  const now = Date.now();
  const { id, quantity } = order;
  const [claim] = await env.DB.batch([
    env.DB.prepare(`INSERT OR IGNORE INTO supplier_fulfillment(orderId,state,updatedAt)
      SELECT id,'ready',? FROM orders WHERE id=? AND paidAt IS NOT NULL AND status='processing'
      AND NOT EXISTS (SELECT 1 FROM delivery_emails WHERE orderId=orders.id)
      ${automatic ? `AND ${verifiedInventoryOrder}` : ""}
      AND (SELECT COUNT(*) FROM current_inventory WHERE product IN (?,?) AND orderId IS NULL AND batchOrderId IS NULL)>=?`).bind(now,id,product,stockAlias(product),quantity),
    env.DB.prepare(`UPDATE inventory_cards SET batchOrderId=? WHERE changes()=1 AND id IN
      (SELECT id FROM current_inventory WHERE product IN (?,?) AND orderId IS NULL AND batchOrderId IS NULL
       ORDER BY costCents IS NULL,costCents,createdAt,id LIMIT ?)`).bind(id,product,stockAlias(product),quantity),
    env.DB.prepare(`UPDATE supplier_fulfillment SET card=(
      SELECT group_concat(card || CASE WHEN ?=1 THEN char(10) || instruction ELSE '' END, char(10)||char(10))
      FROM (SELECT card,instruction FROM inventory_cards WHERE batchOrderId=? ORDER BY createdAt,id)),
      instruction=? WHERE orderId=? AND state='ready' AND changes()=?`)
      .bind(Number(gemini || isToken30(order)),id,instructions,id,quantity),
    env.DB.prepare(`INSERT OR IGNORE INTO order_procurement_cost(orderId,goodsNo,supplierName,costCents,source,updatedAt)
      SELECT ?, ?, '已导入库存',
        CASE WHEN COUNT(costCents)=COUNT(*) THEN SUM(costCents)
             WHEN COUNT(costCents)>0 THEN SUM(costCents)+(COUNT(*)-COUNT(costCents))*
               (SELECT costCents/? FROM order_procurement_cost WHERE orderId=? AND source='provisional') END,
        CASE WHEN COUNT(costCents) BETWEEN 1 AND COUNT(*)-1 AND EXISTS
          (SELECT 1 FROM order_procurement_cost WHERE orderId=? AND source='provisional') THEN 'provisional' ELSE 'inventory' END,?
      FROM inventory_cards WHERE batchOrderId=? GROUP BY batchOrderId HAVING COUNT(*)=?${replaceProvisional}`)
      .bind(id,manual ?? (gemini ? geminiPro.id : 'G24433963'),quantity,id,id,now,id,quantity),
  ]);
  if (!claim.meta.changes) throw new HttpError(409, "库存数量已变化或订单正在处理，请刷新。");
  const task = await readSupplierTask(env, id);
  if (!task?.card) throw new HttpError(409, "卡密尚未准备完整，请核查库存。");
  return task;
}

async function sendSupplierTask(env: Env, order: Row, recipient: string, task: SupplierTask | null, ctx?: ExecutionContextLike, automatic = false) {
  const id = order.id;
  if (task?.state !== "ready" || !task.card) throw new HttpError(409, "该订单正在处理或结果待核查，请查看货源及邮件记录，勿重复采购");
  const assigned = (await env.DB.prepare(`SELECT product,guideText,guideExpired FROM guided_inventory
    WHERE orderId=? OR batchOrderId=? ORDER BY createdAt,id`).bind(id,id)
    .all<{product:string;guideText:string|null;guideExpired:number}>()).results;
  if (assigned.some(c=>c.guideExpired)) throw new HttpError(409,"教程已过期，已暂停发货。请更新对应批次教程后重试。");
  if (automatic) {
    // A ready supplier purchase or a different plan's stock still needs the owner.
    const products = vibePayInventoryCandidates(order);
    if (assigned.length !== order.quantity || !assigned.every(c => products.some(p => c.product === p || c.product === stockAlias(p)))) {
      throw new HttpError(409,"请核对订单对应的本店库存。");
    }
  }
  const manual = assigned.some(c=>c.product.startsWith("owner:"));
  const hasGuide = assigned.some(c=>c.guideText);
  if (hasGuide) {
    const guides = assigned.map(c=>c.guideText || task.instruction || "");
    task.instruction = new Set(guides).size===1 ? guides[0] : guides.map((text,i)=>`第 ${i+1} 份使用说明\n${text}`).join("\n\n");
  }
  if (order.supplierPlan === "halfPriceAccountOneMonth" && !task.instruction?.trim()) throw new HttpError(409,"此货源缺少专属教程，请先核查后再发货，勿重复采购。");
  if (task.instruction?.includes("（兑换说明未提供）")) throw new HttpError(409,"库存卡密缺少兑换说明，请核查教程后再发货，勿重复采购。");
  const needsSupplierSupport = !manual && (order.supplierPlan === "plusAccount" || order.supplierPlan === "plus15Day");
  if (needsSupplierSupport && !task.tradeNo?.trim()) throw new HttpError(409, "缺少源头订单编号，请核查采购记录后再发货");
  const support=await emailSupport(env,id);
  const claim = await env.DB.prepare(`UPDATE supplier_fulfillment SET state='sending',updatedAt=?
    WHERE orderId=? AND state='ready'
    ${automatic ? `AND EXISTS (SELECT 1 FROM orders WHERE orders.id=supplier_fulfillment.orderId AND ${verifiedInventoryOrder})` : ""}
    AND NOT EXISTS (
      SELECT 1 FROM guided_inventory WHERE (orderId=? OR batchOrderId=?) AND guideExpired=1
    )`).bind(Date.now(), id, id, id).run();
  if (!claim.meta.changes) throw new HttpError(409, "邮件正在发送，请刷新订单");
  const loginGuide = !hasGuide && order.supplierPlan === "plus15Day" ? "登录步骤：\n1. 打开 ChatGPT 登录页面，输入邮件中的账号和密码。\n2. 将邮件中的 2FA 密钥输入 https://2fa.fun/ 或 https://2fa.live/，获取一次性验证码。\n3. 在登录页面输入验证码。请勿换绑、修改密码或 2FA，否则供货商不再提供质保。" : "";
  const basicMuse = order.product === "muse" && order.supplierPlan === "museBasic";
  const { html, text } = deliveryEmail({ support, title: order.title, code: order.code, card: task.card, includeMuseRebindGuide: order.product === "muse", preserveCard: (isMuseToken300(order) && task.instruction === token300Guide) || (manual && order.supplierPlan !== "museWarranty" && order.supplierPlan !== museOld.id) || order.supplierPlan === muse310.id || order.quantity > 1 || order.supplierPlan === codexPhone.id || order.supplierPlan === geminiPro.id || task.instruction === muse274Guide, instructions: [order.quantity > 1 ? `本单共 ${order.quantity} 份，交付资料逐份分列。` : "", loginGuide, basicMuse ? museBasicLoginGuide : "", support && order.supplierPlan !== muse310.id ? task.instruction?.replaceAll("联系店主","联系售后") : task.instruction || "", order.product === "muse" && !basicMuse && order.supplierPlan !== muse310.id ? (order.supplierPlan === museOld.id ? oldInviteLimit + "。老号封号可补，请保留订单号联系售后。" : order.supplierPlan === "museWarranty" ? newInviteLimit + "。7 天内封号，可以免费换号；请在 8 小时内首次登录验证。" : "本商品不含 7 天质保；首次登录保障期限请联系支持确认。") : ""].filter(Boolean).join("\n\n"), supplierEmail: env.SUPPLIER_SUPPORT_EMAIL, supplierOrderNo: needsSupplierSupport && !support ? task.tradeNo! : undefined });
  const historyId = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO delivery_history(id,orderId,text,state,createdAt) VALUES(?,?,?,'sending',?)").bind(historyId, id, text, Date.now()).run();
  try { await sendEmail(env, `supplier-delivery:${id}`, `${order.title} · 订单 ${order.code}`, html, text, recipient, [], "buyer_delivery"); }
  catch { await env.DB.prepare("UPDATE delivery_history SET state='unknown' WHERE id=?").bind(historyId).run(); await env.DB.prepare("UPDATE supplier_fulfillment SET state='mail_unknown',updatedAt=? WHERE orderId=?").bind(Date.now(), id).run(); throw new HttpError(502, "邮件发送结果不明，请先核查发件箱和客户邮箱；卡密已采购，请勿重复采购"); }
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("UPDATE delivery_history SET state='sent' WHERE id=?").bind(historyId),
    env.DB.prepare("UPDATE supplier_fulfillment SET state='sent',updatedAt=? WHERE orderId=? AND state='sending'").bind(now, id),
    env.DB.prepare("UPDATE orders SET status='complete',stockIssue=0,completedAt=?,delivery=?,updatedAt=? WHERE id=? AND status='processing'").bind(now, JSON.stringify({ method: "email", sentAt: now }), now, id),
    env.DB.prepare("INSERT INTO audit(orderId,action,createdAt) VALUES(?,'supplier_delivery',?)").bind(id, now),
    releasePlus(env,id),
  ]);
  if (order.product !== "partner" && order.amountCents > 10000) {
    const completed = await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(id).first<Row>();
    if (completed) {
      const bonus = finishStandardPartnerBonus(env,completed,ctx);
      if (ctx) ctx.waitUntil(bonus); else await bonus;
    }
  }
  return json({ ok: true });
}

// Vibe Pay is the only customer-facing payment path that can prove payment
// without a shop-owner review. When that proof is present, a ready local card
// may be reserved and emailed in the background. Supplier purchasing remains a
// shop-owner action, and the GPT Plus 90/89 yuan inventory is intentionally
// excluded because it contains half-price qualification accounts that need a
// separate top-up card. Muse 310 is a bundle too. A standalone old account
// uses its own complete inventory and never borrows either bundle component.
const manualOnlyVibePayInventoryPlans = new Set(["vietnamPlus30", muse310.id]);

// Check the same proof on scheduled retries, stock reservation and mail claim.
// Never treat a manual reference or a purchase in progress as an automatic sale.
const verifiedInventoryOrder = `orders.status='processing' AND orders.paidAt IS NOT NULL
  AND orders.product!='partner' AND orders.method='alipay' AND orders.delivery IS NULL
  AND orders.reference=('vibepay:' || orders.id)
  AND EXISTS (SELECT 1 FROM order_vibe_pay vp WHERE vp.orderId=orders.id
    AND vp.externalBuyerId=orders.id AND vp.decision='ALLOW' AND vp.confirmedAt=orders.paidAt)
  AND NOT EXISTS (SELECT 1 FROM delivery_emails WHERE orderId=orders.id)
  AND NOT EXISTS (SELECT 1 FROM purchase_reservations WHERE orderId=orders.id)
  AND NOT EXISTS (SELECT 1 FROM commission_controls WHERE orderId=orders.id AND state IN ('hold','refunded'))`;

function vibePayInventoryCandidates(order: Row): string[] {
  if (manualOnlyVibePayInventoryPlans.has(order.supplierPlan || "")) return [];
  if (order.product === "muse-token" && !isToken30(order) && !isMuseToken300(order)) return [];
  const owner = ownerStockKey(order);
  if (owner) return [owner];
  if (order.supplierPlan === geminiPro.id) return [geminiInventory];
  return inventoryProducts(order);
}

async function autoDeliverVibePayInventory(env: Env, order: Row, ctx?: ExecutionContextLike, mailReady = false): Promise<boolean> {
  if (order.product === "partner" || order.status !== "processing" || !order.paidAt ||
    order.method !== "alipay" || order.reference !== `vibepay:${order.id}`) return false;
  const candidates = vibePayInventoryCandidates(order);
  const recipient = order.product === "muse-token" ? order.contactEmail : order.target;
  if (!candidates.length || !recipient || !validDeliveryAddress(recipient)) return false;
  if (!hasEmailConfig(env) || (!mailReady && !await hasBuyerDelivery(env))) return false;

  const existing = await readSupplierTask(env, order.id);
  if (existing?.state === "ready") {
    try {
      await sendSupplierTask(env, order, recipient, existing, ctx, true);
      return true;
    } catch (error) {
      console.error("vibepay_auto_delivery_failed", error instanceof Error ? error.name : "UnknownError");
      return false;
    }
  }
  if (existing) return false;

  for (const product of candidates) {
    const alias = stockAlias(product);
    const available = await env.DB.prepare("SELECT COUNT(*) AS count FROM current_inventory WHERE product IN (?,?) AND orderId IS NULL AND batchOrderId IS NULL")
      .bind(product, alias).first<{ count: number }>();
    if ((available?.count ?? 0) < order.quantity) continue;
    try {
      const task = await reserveInventoryBatch(env, order, product, true);
      await sendSupplierTask(env, order, recipient, task, ctx, true);
      return true;
    } catch (error) {
      // A failed reservation or mail send is left for the existing owner-side
      // recovery flow. Never fall through to a supplier purchase here.
      console.error("vibepay_auto_delivery_failed", error instanceof Error ? error.name : "UnknownError");
      return false;
    }
  }
  return false;
}

async function retryVibePayInventoryDeliveries(env: Env, ctx?: ExecutionContextLike) {
  if (!hasEmailConfig(env)) return;
  const excluded = [...manualOnlyVibePayInventoryPlans];
  // Exclude manual work before applying the limit. Rotate between products so
  // a long queue of out-of-stock orders cannot hide a freshly restocked item.
  const rows = await env.DB.prepare(`SELECT orders.* FROM orders
    LEFT JOIN supplier_fulfillment sf ON sf.orderId=orders.id
    WHERE ${verifiedInventoryOrder}
      AND COALESCE(orders.supplierPlan,'') NOT IN (${excluded.map(() => "?").join(",")})
      AND (sf.orderId IS NULL OR (sf.state='ready' AND EXISTS (
        SELECT 1 FROM current_inventory WHERE batchOrderId=orders.id)))
    ORDER BY ROW_NUMBER() OVER (PARTITION BY orders.product,COALESCE(orders.supplierPlan,orders.title)
      ORDER BY orders.updatedAt,orders.id),orders.updatedAt,orders.id LIMIT 20`).bind(...excluded).all<Row>();
  if (!rows.results.length || !await hasBuyerDelivery(env)) return;
  for (const order of rows.results) {
    await autoDeliverVibePayInventory(env, order, ctx, true).catch(() => undefined);
  }
}

function adminPhone(value: unknown) {
  const phone = str(value, 24).replace(/[ -]/g, "");
  return /^1[3-9]\d{9}$/.test(phone) ? "+86" + phone : /^\+[1-9]\d{7,14}$/.test(phone) ? phone : "";
}

function smsReady(env: Env) {
  return aliyunReady(env) || (!!env.ADMIN_SMS_TOKEN && !!env.ADMIN_SMS_URL?.startsWith("https://"));
}

async function loginSms(env: Env, request: Request, input: Record<string, unknown>, send: boolean, scope = "admin", eligible = true) {
  const phone = adminPhone(input.phone);
  const phones = env.ADMIN_PHONES?.split(",").map(adminPhone).filter(Boolean);
  const ownerHashes = env.ADMIN_PHONE_HASHES?.split(",").filter(v=>/^[a-f0-9]{64}$/.test(v));
  const token = aliyunReady(env) ? env.ALIYUN_SMS_KEY_SECRET : env.ADMIN_SMS_TOKEN;
  if ((scope === "admin" && !phones?.length && !ownerHashes?.length) || !token || !smsReady(env))
    throw new HttpError(503, "短信服务未配置完成");
  if (aliyunReady(env) && !/^\+861[3-9]\d{9}$/.test(phone)) throw new HttpError(400,"请输入中国大陆手机号");
  const ownerKey = await hash("owner-sms:" + phone);
  const allowed = !!phone && (scope === "admin" ? phones?.some(value => same(value, phone)) ||
    ownerHashes?.some(value=>same(value,ownerKey)) : eligible);
  const id = await hash(scope + ":" + phone);
  const now = Date.now();
  const digest = (code: string) => hash(token + ":sms:" + id + ":" + code);
  if (send) {
    await limit(env, request, scope === "admin" ? "admin-sms" : "agent-sms", 6, 900);
    if (!allowed) return;
    const bucket = "sms:" + await hash(phone) + ":" + Math.floor(now / 3600000);
    const quota = await env.DB.prepare("INSERT INTO rate_limits(key,hits,expiresAt) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET hits=hits+1 RETURNING hits")
      .bind(bucket, now + 3600000).first<{hits:number}>();
    if (!quota || quota.hits > 10) throw new HttpError(429, "短信请求过多，请稍后再试");
    const digits = new Uint32Array(1);
    do { crypto.getRandomValues(digits); } while (digits[0] >= 4294000000);
    const code = String(digits[0] % 1000000).padStart(6, "0");
    const proof = await digest(code);
    const issued = await env.DB.prepare(`INSERT INTO admin_sms(id,proof,issued,attempts) VALUES(?,?,?,0)
      ON CONFLICT(id) DO UPDATE SET proof=excluded.proof,issued=excluded.issued,attempts=0
      WHERE issued<=?`).bind(id, proof, now, now - 60000).run();
    if (!issued.meta.changes) throw new HttpError(429, "请在 60 秒后重新获取验证码");
    try {
      if (aliyunReady(env)) {
        await sendAliyunCode(env,phone,code);
      } else {
        const response = await fetch(env.ADMIN_SMS_URL!, {
          method: "POST", redirect: "manual", signal: AbortSignal.timeout(10000),
          headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
          body: JSON.stringify({ phone, code, expiresIn: 300 }),
        });
        if (!response.ok || (await response.json() as {ok?:boolean}).ok !== true) throw new Error();
      }
    } catch {
      await env.DB.prepare("UPDATE admin_sms SET proof=NULL WHERE proof=?").bind(proof).run();
      throw new HttpError(502, "短信发送失败，请稍后重新获取");
    }
    return;
  }
  const code = str(input.code, 6);
  if (allowed && /^\d{6}$/.test(code)) {
    const proof = await digest(code);
    const result = await env.DB.prepare(`UPDATE admin_sms SET attempts=attempts+1,
      proof=CASE WHEN proof=? THEN NULL ELSE proof END
      WHERE id=? AND proof IS NOT NULL AND attempts<5 AND issued>? RETURNING proof`)
      .bind(proof, id, now - 300000).first<{proof:string|null}>();
    if (result?.proof === null) return;
  }
  if (scope === "admin") await noteIncident(env, "login");
  throw new HttpError(401, "手机号或验证码不正确，或验证码已失效");
}

async function authorizedOwner(env:Env,owner:string) {
  if (env.ADMIN_PHONE_HASHES?.split(",").includes(owner)) return true;
  for (const item of env.ADMIN_PHONES?.split(",") ?? []) {
    const phone=adminPhone(item);
    if (phone && same(owner,await hash("owner-sms:"+phone))) return true;
  }
  return false;
}

async function ownerSession(env:Env,request:Request,owner:string,method:string,mini=false) {
  const session=await hash(crypto.randomUUID()+crypto.randomUUID());
  const id=await hash(session),now=Date.now();
  const device=mini?"小程序":/iPhone|iPad/.test(request.headers.get("User-Agent")||"")?"苹果移动设备":/Android/.test(request.headers.get("User-Agent")||"")?"安卓设备":"电脑或浏览器";
  const writes=[env.DB.prepare("INSERT INTO sessions(hash,expiresAt) VALUES(?,?)").bind(id,now+28800000)];
  if(owner) writes.push(env.DB.prepare("INSERT INTO admin_login_history VALUES(?,?,?,?)").bind(owner,now,method,device),
    env.DB.prepare("INSERT INTO admin_devices VALUES(?,?,?,?,?)").bind(id,owner,now,method,device));
  await env.DB.batch(writes);
  return mini ? json({ok:true,session}) : json({ok:true},200,{"Set-Cookie":cookieHeader(request,session,28800)});
}

async function admin(env: Env, request: Request, path: string, syncTelegram: () => void, ctx: ExecutionContextLike) {
  const sms = env.ADMIN_LOGIN_MODE === "sms";
  if (path === "/api/admin/login-mode" && request.method === "GET") return json({sms,factors:sms && !!env.ADMIN_FACTOR_KEY});
  if (sms && path==="/api/admin/passkey" && request.method==="POST") {
    await limit(env,request,"passkey",20,900);
    const input=await body(request,32768);
    if(input.action==="start") return json(await signInOptions(env.DB));
    const owner=await signInKey(env.DB,input).catch(()=>null);
    if(!owner || !await authorizedOwner(env,owner)) {
      await noteIncident(env,"login");
      throw new HttpError(401,"通行密钥验证失败");
    }
    return ownerSession(env,request,owner,"passkey");
  }
  if (sms && path === "/api/admin/login-code" && request.method === "POST") {
    await loginSms(env, request, await body(request), true);
    return json({ ok: true });
  }
  if ((path === "/api/admin/login" || path === "/api/admin/mini-login") && request.method === "POST") {
    const miniLogin = path.endsWith("/mini-login");
    if (miniLogin && request.headers.has("Origin")) throw new HttpError(403, "请求来源无效");
    await limit(env, request, "login", 8, 900);
    const input = await body(request);
    if (sms) {
      await loginSms(env,request,input,false);
      const owner=await hash("owner-sms:"+adminPhone(input.phone));
      const method=await verifyFactor(env,owner,str(input.factor,40));
      if(!method) {
        await noteIncident(env,"login");
        throw new HttpError(401,"请重新获取短信，并输入最新验证器动态码或恢复码");
      }
      return ownerSession(env,request,owner,method,miniLogin);
    }
    else {
      if (!/^[a-f0-9]{64}$/.test(env.ADMIN_PASSWORD_HASH || "")) throw new HttpError(503, "工作台尚未配置登录密码");
      const password = str(input.password, 256);
      if (!password || !same(await hash(password), env.ADMIN_PASSWORD_HASH)) {
        await noteIncident(env, "login");
        throw new HttpError(401, "密码不正确");
      }
    }
    return ownerSession(env,request,"","password",miniLogin);
  }
  const owner=await requireAdmin(env, request);
  if (path==="/api/admin/agent-self-email" && request.method==="POST") {
    if (!owner) throw new HttpError(403,"仅店主可维护代理本人邮箱");
    const input=await body(request);
    const id=str(input.id,64), email=str(input.email,254);
    if (!id || typeof input.email!=="string" || (input.email.trim() && !/^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$/.test(email)))
      throw new HttpError(400,"请填写有效的本人邮箱");
    if (!await env.DB.prepare("SELECT 1 FROM agents WHERE id=?").bind(id).first()) throw new HttpError(404,"代理不存在");
    const now=Date.now();
    await env.DB.batch([
      email ? env.DB.prepare(`INSERT INTO agent_self_email(agentId,email,updatedAt) VALUES(?,?,?)
        ON CONFLICT(agentId) DO UPDATE SET email=excluded.email,updatedAt=excluded.updatedAt`).bind(id,email,now)
        : env.DB.prepare("DELETE FROM agent_self_email WHERE agentId=?").bind(id),
      env.DB.prepare("INSERT INTO agent_audit(action,agentId,createdAt) VALUES('self_email_update',?,?)").bind(id,now),
    ]);
    return json({ok:true});
  }
  if (path === "/api/admin/partner-applications") {
    if (!owner) throw new HttpError(403,"仅店主可审核合伙人申请");
    const sms=env.AGENT_SMS_ENABLED==="true";
    if (request.method==="GET") return json({...await listApplications(env.DB,new URL(request.url)),sms});
    if (request.method!=="POST") throw new HttpError(405,"请求方式无效");
    await limit(env,request,"partner-review",60,3600);
    const input=await body(request);
    if (["approve","resend"].includes(String(input.action))) {
      if (!hasEmailConfig(env)) throw new HttpError(503,"请先配置发信服务");
    }
    const reviewed=await reviewApplication(env.DB,input,async (attempt,email,member,salt)=>{
      await invite(env.DB,member,salt,email,agentMail(env,"partner-login:"+attempt));
    },input.asyncMail===true ? task=>ctx.waitUntil(task.then(state=>publishPartner(env,state==="sent"?"mail":"mailFailed"))) : undefined);
    if (input.action==="approve" && input.asyncMail===true) publishPartner(env,"review",ctx);
    return json(reviewed);
  }
  if(sms && path==="/api/admin/factors" && request.method==="POST") {
    if(!env.ADMIN_FACTOR_KEY) throw new HttpError(503,"尚未配置安全中心");
    const input=await body(request,32768);
    if(input.action!=="status") await limit(env,request,"factor-change",20,900);
    const result=await manageFactors(env,await hash(adminSession(request)),input).catch(()=>null);
    if(!result || result.invalid) throw new HttpError(400,"验证失败或已过期，请重新开始");
    return json(result);
  }
  if (path==="/api/admin/withdrawal-count" && request.method==="GET") {
    const row=await env.DB.prepare(`SELECT (SELECT COUNT(*) FROM agent_withdrawals WHERE status='pending') AS count,
      (SELECT COUNT(*) FROM partner_applications WHERE status='pending' OR mailState='failed' OR (mailState='sending' AND mailAt<=?)) AS applications`)
      .bind(Date.now()-120000).first<{count:number;applications:number}>();
    return json({count:row?.count||0,applications:owner ? row?.applications||0 : null});
  }
  const affectsDelivery = request.method === "POST" && [
    "/api/admin/update", "/api/admin/supplier-deliver", "/api/admin/send-delivery", "/api/admin/confirm-external-delivery", "/api/admin/vibe-pay/check",
  ].includes(path);
  try { return await authenticatedAdmin(env, request, path, owner,ctx); }
  finally { if (affectsDelivery) syncTelegram(); }
}

async function customerThreads(env:Env,email:string) {
  if (!env.GMAIL_SCRIPT_URL || !env.GMAIL_SCRIPT_TOKEN) return {messages:[],mailError:"邮箱读取尚未配置"};
  let result: {ok?:boolean;message?:string;messages?:Array<{subject:string;[key:string]:unknown}>};
  try { const response=await fetch(env.GMAIL_SCRIPT_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token:env.GMAIL_SCRIPT_TOKEN,purpose:"customer_threads",email}),redirect:"follow",signal:AbortSignal.timeout(15000)}); result=await response.json(); }
  catch { return {messages:[],mailError:"邮箱读取失败，请检查邮件桥接部署和授权"}; }
  if (!result.ok || !Array.isArray(result.messages)) {
    const reasons: Record<string,string> = { unauthorized:"邮件桥接令牌不匹配，请检查脚本属性与线上配置", invalid_id:"线上邮件桥接仍是旧版本，请在原部署选择新版本并部署", invalid_purpose:"线上邮件桥接仍是旧版本，请在原部署选择新版本并部署", invalid_email:"邮箱地址未通过邮件桥接校验", send_failed:"邮件桥接执行失败；请检查 Apps Script 的执行记录及 Gmail 授权" };
    return {messages:[],mailError:reasons[result.message || ""] || "邮件桥接返回异常，请检查部署和授权"};
  }
  return {messages:result.messages,mailError:undefined};
}

// Only one actor can move a particular delivery attempt out of review.
// The attempt ID also rejects a stale window after a later attempt fails.
async function resolveManualAttempt(env: Env, order: Row, attempt: string, result:
  { sentAt: number } | { recipient: string }) {
  const now = Date.now();
  const sent = "sentAt" in result;
  const original = order.product === "muse-token" ? order.contactEmail : order.target;
  if (!original || !attempt || order.product === "partner") return false;
  const [claimed] = await env.DB.batch([
    env.DB.prepare(`UPDATE delivery_history SET state=? WHERE id=? AND orderId=? AND state='unknown'
      AND EXISTS (SELECT 1 FROM delivery_emails WHERE orderId=? AND status='unknown' AND sentAt IS NULL AND sendCount=0)
      AND EXISTS (SELECT 1 FROM orders WHERE id=? AND paidAt IS NOT NULL AND status='processing'
        AND completedAt IS NULL AND CASE WHEN product='muse-token' THEN contactEmail ELSE target END=?)
      AND NOT EXISTS (SELECT 1 FROM supplier_fulfillment WHERE orderId=?)
      AND NOT EXISTS (SELECT 1 FROM delivery_history WHERE orderId=? AND id<>? AND state IN ('unknown','sending','sent','confirmed'))`)
      .bind(sent ? "sent" : "not_sent",attempt,order.id,order.id,order.id,original,order.id,order.id,attempt),
    env.DB.prepare("UPDATE delivery_emails SET status=?,sentAt=?,sendCount=sendCount+? WHERE orderId=? AND changes()=1")
      .bind(sent ? "sent" : "retry",sent ? result.sentAt : null,Number(sent),order.id),
    sent ? env.DB.prepare("UPDATE orders SET status='complete',stockIssue=0,completedAt=?,delivery=?,updatedAt=? WHERE id=? AND changes()=1")
      .bind(result.sentAt,JSON.stringify({method:"email",sentAt:result.sentAt}),now,order.id)
      : env.DB.prepare(`UPDATE orders SET ${order.product==="muse-token" ? "contactEmail" : "target"}=?,updatedAt=? WHERE id=? AND changes()=1`)
        .bind(result.recipient,now,order.id),
    env.DB.prepare("INSERT INTO audit(orderId,action,createdAt) SELECT ?,?,? WHERE changes()=1")
      .bind(order.id,sent ? "email_reconciled" : original===result.recipient ? "email_retry_authorized" : "email_corrected_retry",now),
  ]);
  return claimed.meta.changes === 1;
}

async function reconcileUnknownDelivery(env: Env, order: Row): Promise<boolean> {
  const recipient = order.product === "muse-token" ? order.contactEmail : order.target;
  if (order.status !== "processing" || !recipient || !validDeliveryAddress(recipient)) return false;
  const pending = await env.DB.prepare(`SELECT id,createdAt,text FROM delivery_history WHERE orderId=? AND state='unknown'
    AND NOT EXISTS (SELECT 1 FROM plus_stock WHERE orderId=? AND usedAt IS NULL)
    ORDER BY createdAt DESC LIMIT 1`).bind(order.id,order.id).first<{id:string;createdAt:number;text:string}>();
  if (!pending || !pending.text || pending.text.length >= 8000) return false;
  const mailbox = await customerThreads(env, recipient);
  const plain = (s:string) => s.replace(/\r\n/g,"\n").trim();
  const matches = mailbox.messages.filter(m => m.direction === "sent" && m.subject === `${order.title} · 订单 ${order.code}`
    && typeof m.date === "number" && m.date >= pending.createdAt-1000 && m.date <= Math.min(Date.now()+1000,pending.createdAt+600000)
    && typeof m.text === "string" && plain(m.text) === plain(pending.text));
  if (matches.length !== 1) return false;
  return resolveManualAttempt(env,order,pending.id,{sentAt:Number(matches[0].date)});
}

async function reconcileRecentUnknownDeliveries(env: Env) {
  const rows = await env.DB.prepare(`SELECT o.* FROM orders o JOIN delivery_emails e ON e.orderId=o.id
    WHERE o.status='processing' AND e.status='unknown' AND o.updatedAt>? ORDER BY o.updatedAt DESC LIMIT 20`)
    .bind(Date.now() - 7 * 86400000).all<Row>();
  await Promise.all(rows.results.map(order => reconcileUnknownDelivery(env, order).catch(() => false)));
}

// Missing rules can only be closed as a verified refund. There is no ledger entry to reverse.
const unconfiguredRefund = `a.ruleVersion=0 AND a.commissionCents=0 AND o.paidAt IS NOT NULL
  AND o.status IN ('processing','complete')
  AND NOT EXISTS (SELECT 1 FROM agent_ledger l WHERE l.orderId=a.orderId)`;

async function authenticatedAdmin(env: Env, request: Request, path: string, owner:boolean,ctx: ExecutionContextLike) {
  if (path === "/api/admin/traffic" && request.method === "GET") {
    const days=Number(new URL(request.url).searchParams.get("days") || "7");
    if (![1,7,30,90].includes(days)) throw new HttpError(400,"请选择今天、近 7、30 或 90 天");
    return json(await trafficReport(env.DB,days));
  }
  if (path === "/api/admin/traffic-order" && request.method === "GET") {
    const id=new URL(request.url).searchParams.get("id") || "";
    const source=await orderTraffic(env.DB,id);
    return json({source});
  }

  if (path.startsWith("/api/admin/owner-")) {
    if (path === "/api/admin/owner-commission" && request.method === "GET") {
      const code=new URL(request.url).searchParams.get("code") || "";
      if (!/^\d{4}$/.test(code)) throw new HttpError(400,"请输入 4 位订单码");
      const row=await env.DB.prepare(`SELECT o.id AS orderId,o.code,o.title,o.amountCents AS saleCents,
        g.name AS agentName,a.commissionCents AS amountCents,
        EXISTS(SELECT 1 FROM agent_withdrawals w WHERE w.agentId=a.agentId AND w.status IN ('paying','unknown')) AS payoutInFlight,
        CASE WHEN c.state='refunded' THEN 'refunded'
          WHEN ${unconfiguredRefund} THEN 'unconfigured'
          WHEN a.ruleVersion=0 AND o.paidAt IS NULL THEN 'unpaid'
          WHEN a.ruleVersion=0 OR a.commissionCents>o.amountCents THEN 'review'
          WHEN c.state='hold' THEN 'held' ELSE 'active' END AS state
        FROM orders o JOIN agent_order_commissions a ON a.orderId=o.id JOIN agents g ON g.id=a.agentId
        LEFT JOIN commission_controls c ON c.orderId=o.id WHERE o.code=?`).bind(code).first<{payoutInFlight:number;[key:string]:unknown}>();
      return json({commission:row ? {...row,payoutInFlight:!!row.payoutInFlight} : null});
    }
    if (path === "/api/admin/owner-commission-action" && request.method === "POST") {
      const input=await body(request), orderId=str(input.orderId,64), action=str(input.action,10), reason=str(input.reason,500), requestId=str(input.requestId,64);
      if (!/^M[a-f0-9]{32}$/.test(orderId) || !["hold","release","refund"].includes(action) || reason.length<10 || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) throw new HttpError(400,"佣金操作或原因无效");
      const row=await env.DB.prepare(`SELECT a.orderId FROM agent_order_commissions a JOIN orders o ON o.id=a.orderId
        WHERE a.orderId=? AND ((a.ruleVersion>0 AND (a.commissionCents IS NULL OR a.commissionCents<=o.amountCents))
          OR (?='refund' AND ${unconfiguredRefund}))`).bind(orderId,action).first();
      if (!row) throw new HttpError(409,"请核对收款和佣金记录。未配置佣金的已收款订单仅可登记退款冲正。");
      const now=Date.now();
      const result=await applyCommissionControl(env.DB,{orderId,operationId:requestId,action:action as CommissionControlAction,reason,now},
        executionId=>reverseBonusStatements(env.DB,orderId,now,executionId));
      if (!result.ok) throw new HttpError(409,"佣金状态已变更，或该代理有打款中、待核查的提现，请先核对后重新查询");
      return json({ok:true,replay:result.replay});
    }
    if (path === "/api/admin/owner-payout-code" && request.method === "GET") {
      const id=new URL(request.url).searchParams.get("withdrawalId") || ""; if (!/^[a-f0-9]{64}$/.test(id)) throw new HttpError(400,"提现编号无效");
      const row=await env.DB.prepare("SELECT p.image,p.mime FROM agent_withdrawals w JOIN agent_payout_codes p ON p.id=w.payoutCodeId WHERE w.id=?").bind(id).first<{image:string;mime:string}>();
      if (!row) throw new HttpError(404,"未提供收款码");
      const raw=atob(row.image),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
      return new Response(bytes,{headers:{"Content-Type":row.mime,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'"}});
    }
    if (path === "/api/admin/owner-withdrawals" && request.method === "GET") {
      const rawPage=new URL(request.url).searchParams.get("page") || "0";
      if (!/^\d{1,5}$/.test(rawPage)) throw new HttpError(400,"页码无效");
      const page=Number(rawPage);
      const rows=await env.DB.prepare("SELECT w.id,w.agentId,a.name AS agentName,w.amountCents,w.status,w.requestedAt,w.approvedAt,w.dueAt,w.paidAt,w.paymentReference,p.method AS payoutMethod,w.payoutCodeId FROM agent_withdrawals w JOIN agents a ON a.id=w.agentId LEFT JOIN agent_payout_codes p ON p.id=w.payoutCodeId ORDER BY CASE WHEN w.status IN ('pending','approved','paying','unknown') THEN 0 ELSE 1 END,w.requestedAt ASC,w.id ASC LIMIT 51 OFFSET ?").bind(page*50).all();
      return json({withdrawals:rows.results.slice(0,50),page,hasMore:rows.results.length>50});
    }
    if (path === "/api/admin/owner-withdrawal-action" && request.method === "POST") {
      const input=await body(request), id=str(input.id,64), action=str(input.action,20), now=Date.now();
      if (!/^[a-f0-9]{64}$/.test(id) || !["approve","reject","begin_payout","mark_unknown","mark_paid","release_unpaid"].includes(action)) throw new HttpError(400,"提现操作无效");
      const reference=action === "mark_paid" ? str(input.paymentReference,100) : "";
      const note=action === "release_unpaid" ? str(input.verificationNote,500) : "";
      if (action === "release_unpaid" && (input.confirmedNoTransfer !== true || note.length<10)) throw new HttpError(400,"请确认未转账并填写至少 10 字的核查说明");
      if (action === "mark_paid" && reference.length<6) throw new HttpError(400,"请填写至少 6 位的转账流水号");
      const before=await env.DB.prepare("SELECT status,dueAt,paymentReference FROM agent_withdrawals WHERE id=?").bind(id).first<{status:string;dueAt:number|null;paymentReference:string|null}>();
      if (!before) throw new HttpError(404,"提现申请不存在");
      if (action === "begin_payout" && before.status === "paying") throw new HttpError(409,"该申请已开始打款，请先核查转账状态，勿重复转账");
      if ((action === "approve" && before.status === "approved") || (action === "reject" && before.status === "rejected") || (action === "mark_unknown" && before.status === "unknown") || (action === "mark_paid" && before.status === "paid" && before.paymentReference === reference)) return json({ok:true});
      if (action === "begin_payout" && before.status === "approved" && (before.dueAt === null || before.dueAt>now)) throw new HttpError(409,"尚未到批准后的次日，不能开始打款");
      const covered=" AND NOT EXISTS(SELECT 1 FROM agent_order_attribution x JOIN commission_controls c ON c.orderId=x.orderId WHERE x.agentId=agent_withdrawals.agentId AND c.state='hold') AND COALESCE((SELECT SUM(l.amountCents) FROM agent_ledger l WHERE l.agentId=agent_withdrawals.agentId AND l.availableAt<=? AND l.kind IN ('commission','adjustment')),0)>=COALESCE((SELECT SUM(w.amountCents) FROM agent_withdrawals w WHERE w.agentId=agent_withdrawals.agentId AND w.status IN ('pending','approved','paying','unknown','paid')),0)";
      const sql=action === "approve" ? "UPDATE agent_withdrawals SET status='approved',approvedAt=?,dueAt=?,updatedAt=? WHERE id=? AND status='pending'"+covered
        : action === "reject" ? "UPDATE agent_withdrawals SET status='rejected',updatedAt=? WHERE id=? AND status IN ('pending','approved')"
        : action === "begin_payout" ? "UPDATE agent_withdrawals SET status='paying',updatedAt=? WHERE id=? AND status='approved' AND dueAt<=?"+covered
        : action === "mark_unknown" ? "UPDATE agent_withdrawals SET status='unknown',updatedAt=? WHERE id=? AND status='paying'"
        : action === "release_unpaid" ? "UPDATE agent_withdrawals SET status='rejected',updatedAt=? WHERE id=? AND status='unknown'"
        : "UPDATE agent_withdrawals SET status='paid',paidAt=?,updatedAt=?,paymentReference=? WHERE id=? AND status IN ('paying','unknown')";
      const statement=action === "approve" ? env.DB.prepare(sql).bind(now,payoutDueAt(now),now,id,now) : action === "reject" || action === "mark_unknown" || action === "release_unpaid" ? env.DB.prepare(sql).bind(now,id) : action === "begin_payout" ? env.DB.prepare(sql).bind(now,id,now,now) : env.DB.prepare(sql).bind(now,now,reference,id);
      let result;
      try { result=await env.DB.batch([statement,env.DB.prepare("INSERT INTO withdrawal_audit(withdrawalId,action,createdAt,detail) SELECT ?,?,?,? WHERE changes()=1").bind(id,action,now,note || null)]); }
      catch (error) { if (String(error).includes("UNIQUE")) throw new HttpError(409,"该转账流水号已用于其他提现，请核对"); throw error; }
      if (!result[0].meta.changes) throw new HttpError(409,"提现状态已变更，请刷新后核对");
      return json({ok:true});
    }
    throw new HttpError(404,"接口不存在");
  }
  if (path === "/api/admin/catalog-preferences" && request.method === "POST") {
    const input = await body(request, 32768);
    const products = (await agentProducts(env.DB)).map(item => {
      const key = agentSupplyKey(item.productKey,item.name);
      return {key,section:displaySection(key,item.category)};
    });
    if (input.action === "note") {
      const key = str(input.key, 160);
      if (!products.some(p => p.key === key) &&
          !(key.startsWith("custom:") && await env.DB.prepare("SELECT id FROM custom_products WHERE id=?").bind(key.slice(7)).first())) {
        throw new HttpError(404,"找不到商品，请刷新");
      }
      if (typeof input.note !== "string" || input.note.length > 2000) throw new HttpError(400,"备注最多 2000 字");
      const note = input.note.trim();
      await env.DB.prepare("INSERT INTO owner_supply_notes(productKey,note) VALUES(?,?) ON CONFLICT(productKey) DO UPDATE SET note=excluded.note").bind(key,note).run();
      return json({ok:true});
    }
    if (input.action !== "order" || !Array.isArray(input.keys)) throw new HttpError(400,"请选择排序商品");
    const section = str(input.section);
    const available = new Set(products.filter(p=>p.section===section).map(p=>p.key));
    const keys = input.keys;
    if (!available.size || keys.length !== available.size || new Set(keys).size !== keys.length ||
        keys.some(key => typeof key !== "string" || !available.has(key))) {
      throw new HttpError(409,"分类商品已变化，请刷新后重新排序");
    }
    await env.DB.prepare("INSERT INTO catalog_display_order(section,orderedKeys) VALUES(?,?) ON CONFLICT(section) DO UPDATE SET orderedKeys=excluded.orderedKeys")
      .bind(section,JSON.stringify(keys)).run();
    return json({ok:true});
  }
  if (path === "/api/admin/product-promotion" && request.method === "POST") {
    const input = await body(request);
    const key = str(input.key,150);
    if (!key) throw new HttpError(400,"商品标识无效");
    if (input.enabled === false) {
      await env.DB.prepare("DELETE FROM product_promotions WHERE productKey=?").bind(key).run();
      return json({ok:true});
    }
    const label = typeof input.label === "string" ? input.label.trim() : "";
    const endsAt = input.endsAt;
    if (input.enabled !== true || !label || label.length > 10 || typeof endsAt !== "number" ||
        !Number.isSafeInteger(endsAt) || endsAt <= Date.now() || endsAt > 8640000000000000) {
      throw new HttpError(400,"请填写 1–10 字的促销文案及未来的截止时间");
    }
    const product = (await agentProducts(env.DB,false)).find(p => agentSupplyKey(p.productKey,p.name) === key);
    if (!product) throw new HttpError(400,"商品不存在或未上架");
    const price = input.priceCents;
    if (price !== undefined && (typeof price !== "number" || !Number.isSafeInteger(price) ||
        price < 1 || price >= product.priceCents)) {
      throw new HttpError(400,"优惠价须低于日常售价，最低为 0.01 元。");
    }
    await env.DB.prepare(`INSERT INTO product_promotions(productKey,label,endsAt,priceCents) VALUES(?,?,?,?)
      ON CONFLICT(productKey) DO UPDATE SET label=excluded.label,endsAt=excluded.endsAt,
      priceCents=COALESCE(excluded.priceCents,CASE WHEN product_promotions.endsAt>? THEN product_promotions.priceCents END)`)
      .bind(key,label,endsAt,price ?? null,Date.now()).run();
    return json({ok:true});
  }
  if (path === "/api/admin/product-price" && request.method === "POST") {
    const input = await body(request), key = str(input.key, 150), cents = input.priceCents;
    if (!key) throw new HttpError(400, "商品标识无效");
    if (!Number.isSafeInteger(cents) || Number(cents) < 1 || Number(cents) > 100000000) throw new HttpError(400, "请填写有效的商品售价（0.01 至 1,000,000 元）");
    const now = Date.now();
    const promotion = (await activePromotions(env.DB))[key];
    if (promotion?.priceCents && Number(cents) <= promotion.priceCents)
      throw new HttpError(400,"日常售价须高于当前优惠价，请先调整或结束优惠。");
    if (key.startsWith("custom:")) {
      const updated = await env.DB.prepare("UPDATE custom_products SET priceCents=?,updatedAt=? WHERE id=?").bind(Number(cents), now, key.slice(7)).run();
      if (!updated.meta.changes) throw new HttpError(404, "商品不存在");
      return json({ ok: true, key, priceCents: Number(cents) });
    }
    if (!(await agentProducts(env.DB)).some(p => agentSupplyKey(p.productKey, p.name) === key)) {
      throw new HttpError(400, "商品不存在");
    }
    await env.DB.prepare("INSERT INTO product_price_overrides(productKey,priceCents,updatedAt) VALUES(?,?,?) ON CONFLICT(productKey) DO UPDATE SET priceCents=excluded.priceCents,updatedAt=excluded.updatedAt")
      .bind(key, Number(cents), now).run();
    return json({ ok: true, key, priceCents: Number(cents) });
  }
  if (path === "/api/admin/product-sale-state" && request.method === "POST") {
    const {key,state} = await body(request);
    if (typeof key !== "string" || (state !== "normal" && state !== "soldOut" && state !== "paused"))
      throw new HttpError(400,"请选择商品和销售状态");
    if (!(await agentProducts(env.DB)).some(p => agentSupplyKey(p.productKey,p.name) === key))
      throw new HttpError(404,"商品不存在或已下架");
    if (state === "normal") {
      await env.DB.prepare("DELETE FROM product_sale_holds WHERE productKey=?").bind(key).run();
    } else {
      await env.DB.prepare("INSERT OR REPLACE INTO product_sale_holds(productKey,state,updatedAt) VALUES(?,?,?)")
        .bind(key,state,Date.now()).run();
    }
    return json({key,state});
  }
  if (path === "/api/admin/custom-products" && request.method === "GET") { const rows=await env.DB.prepare("SELECT id,title,category,description,priceCents,goodsNo,instructions,active FROM custom_products ORDER BY createdAt DESC").all(); return json({items:rows.results.map(r=>({...r,active:!!r.active}))}); }
  if (path === "/api/admin/custom-products" && request.method === "POST") {
    const input=await body(request), existingId=str(input.id,64), title=str(input.title,100), category=str(input.category,40), description=str(input.description,1200), goodsNo=str(input.goodsNo,30), instructions=str(input.instructions,2000), cents=input.priceCents;
    if (!title || !category || !description || !Number.isSafeInteger(cents) || Number(cents)<1 || Number(cents)>100000000 || typeof input.active!=="boolean" || (goodsNo && !/^G[0-9]+$/.test(goodsNo)) || (existingId && !/^[a-f0-9-]{36}$/i.test(existingId))) throw new HttpError(400,"请检查商品名称、分类、介绍、售价和货源编号");
    const id=existingId || crypto.randomUUID(), now=Date.now();
    if (existingId) {const result=await env.DB.prepare("UPDATE custom_products SET title=?,category=?,description=?,priceCents=?,goodsNo=?,instructions=?,active=?,updatedAt=? WHERE id=?").bind(title,category,description,cents,goodsNo,instructions,input.active?1:0,now,id).run();if(!result.meta.changes) throw new HttpError(404,"商品不存在");}
    else await env.DB.prepare("INSERT INTO custom_products(id,title,category,description,priceCents,goodsNo,instructions,active,createdAt,updatedAt) VALUES(?,?,?,?,?,?,?,?,?,?)").bind(id,title,category,description,cents,goodsNo,instructions,input.active?1:0,now,now).run();
    return json({id,ok:true});
  }
  if (path === "/api/admin/agents" && request.method === "GET") {
    const personal=owner ? `(SELECT email FROM agent_self_email WHERE agentId=a.id) AS selfEmail,
      COALESCE((SELECT email FROM agent_email WHERE agentId=a.id),(SELECT email FROM partner_applications WHERE status='approved' AND memberId=a.id)) AS applicationEmail,` : "";
    const agents = await env.DB.prepare(`SELECT ${personal}a.id,a.name,a.referralCode,a.status,a.createdAt,${phoneBoundSql},EXISTS(SELECT 1 FROM agent_credentials ac WHERE ac.agentId=a.id) AS hasLogin,COUNT(o.id) AS orderCount,COALESCE(SUM(CASE WHEN o.status='complete' AND COALESCE(c.state,'active')!='refunded' THEN 1 ELSE 0 END),0) AS completedOrderCount,COALESCE(SUM(CASE WHEN c.state='refunded' THEN 1 ELSE 0 END),0) AS refundedOrderCount FROM agents a LEFT JOIN agent_order_attribution x ON x.agentId=a.id LEFT JOIN orders o ON o.id=x.orderId LEFT JOIN commission_controls c ON c.orderId=o.id WHERE NOT EXISTS(SELECT 1 FROM agent_team t WHERE t.memberId=a.id) AND NOT EXISTS(SELECT 1 FROM agent_removals WHERE agentId=a.id) GROUP BY a.id ORDER BY a.createdAt DESC`).all();
    const members=await env.DB.prepare(`SELECT ${personal}a.id,a.name,a.referralCode,a.status,t.partnerId,${phoneBoundSql},
      EXISTS(SELECT 1 FROM agent_credentials ac WHERE ac.agentId=a.id) AS hasLogin
      FROM agents a JOIN agent_team t ON t.memberId=a.id WHERE NOT EXISTS (SELECT 1 FROM agent_team_removals d WHERE d.memberId=t.memberId) ORDER BY a.createdAt DESC`).all();
    const rules = await env.DB.prepare("SELECT productKey,amountCents,updatedAt FROM agent_commission_rules ORDER BY productKey").all();
    const rates = await env.DB.prepare("SELECT agentId,productKey,rateBps FROM agent_product_rates WHERE agentId NOT IN (SELECT agentId FROM agent_removals)").all();
    const policies=await supplyMap(env);
    const products=(await agentProducts(env.DB)).map(p=>({
      ...p, provisionalUnitCents: policies.get(agentSupplyKey(p.productKey,p.name))?.unitCents,
    }));
    const paid = await env.DB.prepare(`SELECT p.agentId,p.tier,p.rateBps,
      CASE WHEN p.orderId IS NULL AND p.agentId IN (
        SELECT agentId FROM agent_audit WHERE action='membership_free' AND productKey='partner-basic-gift'
      ) THEN 'christmasFree' WHEN p.orderId IS NULL THEN 'free' WHEN o.product!='partner' THEN 'bonus'
        WHEN o.partnerGift=1 THEN 'christmas' ELSE 'paid' END AS source,
      EXISTS(SELECT 1 FROM agent_audit a WHERE a.agentId=p.agentId AND a.action='membership_bonus_reversed') AS reversed
      FROM paid_partners p LEFT JOIN orders o ON o.id=p.orderId WHERE p.agentId NOT IN (SELECT agentId FROM agent_removals)`)
      .all<{agentId:string;tier:string;rateBps:number;source:string;reversed:number}>();
    const memberships = new Map(paid.results.map(({agentId,...details})=>[agentId,details]));
    for (const member of paid.results) {
      for (const product of products) rates.results.push({agentId:member.agentId,rateBps:member.rateBps,productKey:product.productKey});
    }
    return json({canDelete:owner,smsEnabled:env.AGENT_SMS_ENABLED==="true" && smsReady(env),agents:agents.results.map(a=>({...a,membership:memberships.get(String(a.id))})),members:members.results,rules:rules.results,rates:rates.results,products},200,{"Cache-Control":"private, no-store"});
  }
  if (path === "/api/admin/refunded-agent-orders" && request.method === "GET") {
    const params=new URL(request.url).searchParams, page=Number(params.get("page") || 0); if(!Number.isSafeInteger(page)||page<0||page>10000) throw new HttpError(400,"页码无效");
    const rows=await env.DB.prepare("SELECT o.code,o.title,o.amountCents,o.status,a.name AS agentName,c.updatedAt,x.commissionCents FROM agent_order_commissions x JOIN orders o ON o.id=x.orderId JOIN agents a ON a.id=x.agentId JOIN commission_controls c ON c.orderId=o.id WHERE c.state='refunded' ORDER BY c.updatedAt DESC,o.id DESC LIMIT 51 OFFSET ?").bind(page*50).all();
    return json({orders:rows.results.slice(0,50),hasMore:rows.results.length>50},200,{"Cache-Control":"no-store"});
  }
  if (path === "/api/admin/agent-orders" && request.method === "GET") {
    const params = new URL(request.url).searchParams, agentId = params.get("agentId") || "", page = Number(params.get("page") || 0);
    if (!/^[a-f0-9-]{36}$/i.test(agentId) || !Number.isSafeInteger(page) || page < 0 || page > 10000) throw new HttpError(400, "代理或页码无效");
    if (!await env.DB.prepare("SELECT id FROM agents WHERE id=?").bind(agentId).first()) throw new HttpError(404, "代理不存在");
    const rows = await env.DB.prepare(`SELECT o.code,o.title,o.status,o.amountCents,o.target,o.contactEmail,o.createdAt,o.paidAt,o.completedAt,a.commissionCents,a.ruleVersion,
      CASE WHEN c.state='hold' THEN 'hold' WHEN c.state='refunded' THEN 'refunded' WHEN a.commissionCents IS NULL THEN 'cost_pending' WHEN a.ruleVersion=0 THEN 'unconfigured' WHEN a.commissionCents>o.amountCents THEN 'review' WHEN o.status!='complete' OR o.paidAt IS NULL OR o.completedAt IS NULL THEN 'awaiting' WHEN ((MAX(o.paidAt,o.completedAt)+28800000)/86400000+1)*86400000-28800000>? THEN 'pending' ELSE 'matured' END AS settlement,
      CASE WHEN o.paidAt IS NOT NULL AND o.completedAt IS NOT NULL THEN ((MAX(o.paidAt,o.completedAt)+28800000)/86400000+1)*86400000-28800000 ELSE NULL END AS availableAt
      FROM agent_order_commissions a JOIN orders o ON o.id=a.orderId LEFT JOIN commission_controls c ON c.orderId=o.id WHERE a.agentId=? ORDER BY o.createdAt DESC,o.id DESC LIMIT 51 OFFSET ?`).bind(Date.now(),agentId,page*50).all();
    return json({orders:rows.results.slice(0,50),hasMore:rows.results.length>50,page},200,{"Cache-Control":"no-store"});
  }

  if (path === "/api/admin/agent-create" && request.method === "POST") {
    const input=await body(request),email=input.email!=null?address(input.email):"",name=str(input.name,80), password=email?crypto.randomUUID()+crypto.randomUUID():typeof input.password === "string" ? input.password : "";
    if (!name || password.length < 12 || password.length > 256) throw new HttpError(400,"请填写代理名称和至少 12 位密码");
    const id=crypto.randomUUID(), referralCode=crypto.randomUUID().replaceAll("-", ""), salt=crypto.randomUUID().replaceAll("-", ""), now=Date.now();
    const passwordHash=await deriveAgentPassword(password,salt);
    const sent=await emailCreation(env,email,id,salt,[env.DB.prepare("INSERT INTO agents(id,name,referralCode,status,createdAt) VALUES(?,?,?,'active',?)").bind(id,name,referralCode,now),env.DB.prepare("INSERT INTO agent_credentials(agentId,salt,passwordHash,iterations,createdAt) VALUES(?,?,?,100000,?)").bind(id,salt,passwordHash,now),env.DB.prepare("INSERT INTO agent_audit(action,agentId,createdAt) VALUES('create',?,?)").bind(id,now)]);
    return json({id,name,referralCode,sent},201);
  }
  if (path === "/api/admin/agent-reset" && request.method === "POST") {
    await limit(env,request,"owner-agent-reset",20,3600);
    const input=await body(request), id=str(input.id,64), password=input.password;
    if (typeof password!=="string" || password.trim().length<12 || password.length>256) throw new HttpError(400,"密码需为 12 至 256 位");
    if (!await env.DB.prepare("SELECT 1 FROM agents WHERE id=? AND NOT EXISTS (SELECT 1 FROM agent_team_removals WHERE memberId=agents.id) AND NOT EXISTS (SELECT 1 FROM agent_removals WHERE agentId=agents.id)").bind(id).first()) throw new HttpError(404,"代理不存在");
    const salt=crypto.randomUUID().replaceAll("-",""), digest=await deriveAgentPassword(password,salt),now=Date.now();
    await env.DB.batch([
      ...clearAccess(env,id),env.DB.prepare("DELETE FROM agent_phones WHERE agentId=?").bind(id),
      env.DB.prepare(`INSERT INTO agent_credentials(agentId,salt,passwordHash,iterations,createdAt) SELECT ?,?,?,100000,? WHERE NOT EXISTS(SELECT 1 FROM agent_removals WHERE agentId=?)
        ON CONFLICT(agentId) DO UPDATE SET salt=excluded.salt,passwordHash=excluded.passwordHash,iterations=excluded.iterations`).bind(id,salt,digest,now,id),
      env.DB.prepare("DELETE FROM agent_sessions WHERE agentId=?").bind(id),
      env.DB.prepare("INSERT INTO agent_audit(action,agentId,createdAt) VALUES('owner_password_reset',?,?)").bind(id,now),
    ]);
    return json({ok:true},200,{"Cache-Control":"no-store"});
  }
  if (path === "/api/admin/agent-delete" && request.method === "POST") {
    if (!owner) throw new HttpError(403,"仅店主可删除代理");
    const input=await body(request), id=str(input.id,64);
    if (!id || input.confirmed!==true) throw new HttpError(400,"请确认删除代理");
    const current=await env.DB.prepare(`SELECT a.status,t.partnerId FROM agents a
      LEFT JOIN agent_team t ON t.memberId=a.id WHERE a.id=?
      AND NOT EXISTS(SELECT 1 FROM agent_removals WHERE agentId=a.id)
      AND NOT EXISTS(SELECT 1 FROM agent_team_removals WHERE memberId=a.id)`).bind(id)
      .first<{status:string;partnerId:string|null}>();
    if(!current) throw new HttpError(404,"代理不存在或已删除");
    if(input.status!==current.status) throw new HttpError(409,"代理状态已变化，请刷新后重新确认");
    const now=Date.now(), operation=crypto.randomUUID();
    // Claim and revoke in one transaction. A failed claim must not affect login or balances.
    const claimed="EXISTS(SELECT 1 FROM agent_removals WHERE agentId=? AND operation=?)";
    const [,removed]=await env.DB.batch([
      commissionReconciliation(env.DB,id,now),
      env.DB.prepare(`INSERT OR IGNORE INTO agent_removals(agentId,operation,removedAt)
        SELECT a.id,?,? FROM agents a WHERE a.id=? AND a.status=?
        AND NOT EXISTS(SELECT 1 FROM agent_team_removals WHERE memberId=a.id)
        AND NOT EXISTS(SELECT 1 FROM agent_team t LEFT JOIN agent_team_removals r ON r.memberId=t.memberId
          WHERE t.partnerId=a.id AND r.memberId IS NULL)
        AND NOT EXISTS(SELECT 1 FROM agent_order_attribution x JOIN orders o ON o.id=x.orderId
          LEFT JOIN commission_controls c ON c.orderId=o.id
          LEFT JOIN agent_order_commissions v ON v.orderId=x.orderId
          WHERE (x.agentId=a.id OR x.memberId=a.id) AND (c.state='hold'
            OR (COALESCE(c.state,'active')!='refunded' AND (
              o.status IN ('reported','processing') OR (o.status='pending' AND o.expiresAt>?)
              OR (o.status='complete' AND (v.commissionCents IS NULL OR v.commissionCents>o.amountCents))))))
        AND NOT EXISTS(SELECT 1 FROM agent_withdrawals WHERE agentId=a.id AND status IN ('pending','approved','paying','unknown'))
        AND NOT EXISTS(SELECT 1 FROM agent_ledger WHERE agentId=a.id AND availableAt>? AND amountCents!=0)
        AND COALESCE((SELECT SUM(amountCents) FROM agent_ledger WHERE agentId=a.id AND kind IN ('commission','adjustment')),0)
          =COALESCE((SELECT SUM(amountCents) FROM agent_withdrawals WHERE agentId=a.id AND status='paid'),0)`)
        .bind(operation,now,id,current.status,now,now),
      env.DB.prepare("UPDATE agents SET status='disabled' WHERE id=? AND "+claimed).bind(id,id,operation),
      env.DB.prepare("INSERT INTO agent_team_removals(memberId,removedAt) SELECT memberId,? FROM agent_team WHERE memberId=? AND "+claimed).bind(now,id,id,operation),
      ...["agent_sessions","agent_push_subscriptions","agent_self_email","agent_phones","agent_credentials"].map(table=>
        env.DB.prepare("DELETE FROM "+table+" WHERE agentId=? AND "+claimed).bind(id,id,operation)),
      env.DB.prepare("UPDATE partner_applications SET removedAt=?,attempt=NULL,credentialSalt=NULL,mailState=NULL WHERE memberId=? AND "+claimed).bind(now,id,id,operation),
      env.DB.prepare("INSERT INTO agent_audit(action,agentId,createdAt) SELECT 'owner_delete',?,? WHERE "+claimed).bind(id,now,id,operation),
    ]);
    if(!removed.meta.changes) throw new HttpError(409,"无法删除。请刷新并检查下级代理、未完成订单、佣金余额和提现记录。");
    return json({ok:true});
  }
  if (path === "/api/admin/agent-status" && request.method === "POST") {
    const input=await body(request), id=str(input.id,64), status=input.status;
    if (status !== "active" && status !== "disabled") throw new HttpError(400,"状态无效");
    const result=await env.DB.batch([
      env.DB.prepare("UPDATE agents SET status=? WHERE id=? AND NOT EXISTS (SELECT 1 FROM agent_team_removals WHERE memberId=agents.id) AND NOT EXISTS (SELECT 1 FROM agent_removals WHERE agentId=agents.id)").bind(status,id),
      env.DB.prepare("DELETE FROM agent_sessions WHERE (agentId=? OR agentId IN (SELECT memberId FROM agent_team WHERE partnerId=?)) AND ?='disabled'").bind(id,id,status),
      env.DB.prepare("INSERT INTO agent_audit(action,agentId,createdAt) SELECT ?,id,? FROM agents WHERE id=? AND NOT EXISTS (SELECT 1 FROM agent_removals WHERE agentId=agents.id)").bind(status,Date.now(),id),
    ]);
    if (!result[0].meta.changes) throw new HttpError(404,"代理不存在");
    return json({ok:true});
  }
  if (path === "/api/admin/agent-rate" && request.method === "POST") {
    const input = await body(request);
    const id = str(input.id,64), rate = input.rateBps;
    if(await env.DB.prepare("SELECT 1 FROM agent_removals WHERE agentId=?").bind(id).first())throw new HttpError(404,"代理已删除");
    if (await env.DB.prepare("SELECT 1 FROM paid_partners WHERE agentId=?").bind(id).first())
      throw new HttpError(409,"永久合伙人按购买档位分成，不能单独修改。");
    const targets = await rateTargets(env.DB,input,rate !== null);
    if (await env.DB.prepare("SELECT 1 FROM agent_team WHERE memberId=?").bind(id).first())
      throw new HttpError(403,"二级佣金由一级代理设置");
    if (rate !== null && (typeof rate !== "number" || !Number.isSafeInteger(rate) || rate < 0 || rate > 10000)) {
      throw new HttpError(400,"佣金比例应为 0% 至 100%，最多两位小数");
    }
    const now = Date.now();
    const [audit] = await env.DB.batch(targets.flatMap(({productKey}) => [
      env.DB.prepare("INSERT INTO agent_audit(action,agentId,productKey,rateBps,createdAt) SELECT ?,id,?,?,? FROM agents WHERE id=?")
        .bind(rate === null ? "rate_reset" : "rate_set",productKey,rate,now,id),
      rate === null
        ? env.DB.prepare("DELETE FROM agent_product_rates WHERE agentId=? AND productKey=?").bind(id,productKey)
        : env.DB.prepare("INSERT INTO agent_product_rates(agentId,productKey,rateBps,updatedAt) SELECT id,?,?,? FROM agents WHERE id=? ON CONFLICT(agentId,productKey) DO UPDATE SET rateBps=excluded.rateBps,updatedAt=excluded.updatedAt").bind(productKey,rate,now,id),
    ]));
    if (!audit.meta.changes) throw new HttpError(404,"代理不存在");
    return json({ok:true});
  }
  if (path === "/api/admin/agent-rule" && request.method === "POST") {
    const input=await body(request), productKey=str(input.productKey,80), amountCents=input.amountCents;
    const product = (await agentProducts(env.DB)).find(item => item.productKey === productKey);
    if (!product || !Number.isSafeInteger(amountCents) || Number(amountCents)<0 || Number(amountCents)>product.priceCents) throw new HttpError(400,"佣金金额无效，不能超过商品售价");
    const now=Date.now();
    await env.DB.batch([
      env.DB.prepare("INSERT INTO agent_commission_rules(productKey,amountCents,updatedAt) VALUES(?,?,?) ON CONFLICT(productKey) DO UPDATE SET amountCents=excluded.amountCents,updatedAt=excluded.updatedAt").bind(productKey,amountCents,now),
      env.DB.prepare("INSERT INTO agent_audit(action,productKey,amountCents,createdAt) VALUES('rule',?,?,?)").bind(productKey,amountCents,now),
    ]);
    return json({ok:true});
  }
  if (path === "/api/admin/customer-timeline" && request.method === "POST") {
    const input = await body(request), id = str(input.id, 64);
    const order = await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(id).first<Row>();
    const email = order?.product === "muse-token" ? order.contactEmail : order?.target;
    if (!order || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400,"订单没有有效联系邮箱");
    const related = await env.DB.prepare("SELECT id,code,title,status,createdAt,paidAt,completedAt FROM orders WHERE lower(CASE WHEN product='muse-token' THEN contactEmail ELSE target END)=lower(?) ORDER BY createdAt DESC LIMIT 100").bind(email).all<{id:string;code:string;title:string;status:string;createdAt:number}>();
    const result=await customerThreads(env,email);
    if(result.mailError) return json({email,orders:related.results,...result});
    const messages=result.messages.map(message=>{const matches=related.results.filter(o=>new RegExp(`(?:订单\\s*)${o.code}(?!\\d)`).test(message.subject || ""));return {...message,matchedOrder:matches.length===1?matches[0].code:null};});
    return json({email,orders:related.results,messages});
  }
  if (path === "/api/admin/customer-reply" && request.method === "POST") {
    const input=await body(request), id=str(input.id,64), messageId=str(input.messageId,128), message=str(input.message,3000), requestId=str(input.requestId,64);
    const order=await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(id).first<Row>();
    const email=order?.product === "muse-token" ? order.contactEmail : order?.target;
    if (!order || !email || !message || !/^[A-Za-z0-9_-]{1,128}$/.test(messageId) || !/^[a-f0-9-]{36}$/.test(requestId)) throw new HttpError(400,"回复信息无效");
    if (!env.GMAIL_SCRIPT_URL || !env.GMAIL_SCRIPT_TOKEN) throw new HttpError(503,"邮件桥接尚未配置");
    try { const response=await fetch(env.GMAIL_SCRIPT_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token:env.GMAIL_SCRIPT_TOKEN,purpose:"customer_reply",email,messageId,text:message,id:`reply:${requestId}`}),redirect:"follow",signal:AbortSignal.timeout(20000)}); const result=await response.json() as {ok?:boolean}; if (!result.ok) throw new Error("reply_failed"); }
    catch { throw new HttpError(502,"回复结果未确认，请先核查 Gmail 发件箱后再重试"); }
    await env.DB.prepare("INSERT INTO audit(orderId,action,createdAt) VALUES(?,'customer_reply',?)").bind(id,Date.now()).run(); return json({ok:true});
  }
  if (path === "/api/admin/contact-buyer" && request.method === "POST") {
    const input = await body(request), id = str(input.id, 64), message = str(input.message, 3000);
    if (!message) throw new HttpError(400, "请填写要发送给客户的内容");
    const order = await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(id).first<Row>();
    const recipient = order?.product === "muse-token" ? order.contactEmail : order?.target;
    if (!order || !recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) throw new HttpError(400, "此订单没有收件邮箱，无法发送邮件");
    if (!hasEmailConfig(env) || !await hasBuyerDelivery(env)) throw new HttpError(503, "买家邮件服务尚未启用");
    const text = `订单 ${order.code} · ${order.title}\n\n${message}\n\nMuse 商店`;
    const html = `<div style="font-family:Arial;line-height:1.8"><h2>Muse 商店订单消息</h2><p>订单 ${escapeHtml(order.code)} · ${escapeHtml(order.title)}</p><p style="white-space:pre-wrap">${escapeHtml(message)}</p></div>`;
    const mailId=crypto.randomUUID(), createdAt=Date.now();
    const claimed = await env.DB.prepare(`INSERT INTO delivery_history(id,orderId,text,state,createdAt)
      SELECT ?,?,?,'contact_pending',? WHERE NOT EXISTS (
        SELECT 1 FROM delivery_history WHERE orderId=? AND text=? AND state IN ('contact_pending','contact_sent') AND createdAt>?
      )`).bind(mailId,id,text,createdAt,id,text,createdAt-120000).run();
    if (!claimed.meta.changes) throw new HttpError(409, "两分钟内已提交相同邮件，请先核对发件箱，勿重复发送");
    try { await sendEmail(env, `contact:${mailId}`, `Muse 商店订单消息 · ${order.code}`, html, text, recipient, [], "buyer_delivery"); }
    catch { throw new HttpError(502, "邮件发送结果不明，请先检查发件箱后再重试"); }
    await env.DB.batch([
      env.DB.prepare("UPDATE delivery_history SET state='contact_sent' WHERE id=?").bind(mailId),
      env.DB.prepare("INSERT INTO audit(orderId,action,createdAt) VALUES(?,'contact_buyer',?)").bind(id,createdAt),
    ]);
    return json({ ok: true });
  }
  if (path === "/api/admin/order-cost" && request.method === "POST") {
    const input = await body(request), id = str(input.id, 64), goodsNo = str(input.goodsNo, 100), supplierName = str(input.supplierName, 100);
    const cents = input.costCents;
    if (!Number.isSafeInteger(cents) || Number(cents) < 0 || Number(cents) > 100000000) throw new HttpError(400, "请填写有效的采购总成本");
    const [saved] = await env.DB.batch([
      env.DB.prepare(`INSERT INTO order_procurement_cost(orderId,goodsNo,supplierName,costCents,source,updatedAt)
        SELECT id,?,?,?,'manual',? FROM orders WHERE id=? AND paidAt IS NOT NULL AND status IN ('processing','complete')
        ON CONFLICT(orderId) DO UPDATE SET goodsNo=excluded.goodsNo,supplierName=excluded.supplierName,
        costCents=excluded.costCents,source='manual',updatedAt=excluded.updatedAt`).bind(goodsNo,supplierName,Number(cents),Date.now(),id),
      env.DB.prepare("INSERT INTO audit(orderId,action,createdAt) SELECT ?,'order_cost_manual',? WHERE changes()=1").bind(id,Date.now()),
    ]);
    if (!saved.meta.changes) throw new HttpError(409, "请先核实收款");
    return json({ok:true});
  }
  if (path === "/api/admin/leadxus-catalog" && request.method === "GET") {
    const params = new URL(request.url).searchParams;
    const id = params.get("id") || "", page = Number(params.get("page") || 1);
    if ((id && !/^[a-f0-9-]{36}$/i.test(id)) || !Number.isInteger(page) || page < 1 || page > 100) throw new HttpError(400, "商品编号或页码无效");
    if (!leadxusConfigured(env.LEADXUS_RESELLER_API_KEY)) throw new HttpError(503, "未配置货源");
    try {
      const products = await leadxusCatalog(env.LEADXUS_RESELLER_API_KEY, id, page);
      return json({products}, 200, {"Cache-Control":"no-store"});
    } catch (error) {
      throw new HttpError(502, error instanceof LeadxusError ? error.code : "货源目录读取失败");
    }
  }
  if (path === "/api/admin/catalog" && request.method === "GET") {
    const sales = await env.DB.prepare("SELECT product,title,supplierPlan,SUM(quantity) AS sales FROM orders WHERE paidAt IS NOT NULL GROUP BY product,title,supplierPlan").all<{product:string;title:string;supplierPlan:string|null;sales:number}>();
    const customStock = await env.DB.prepare(`SELECT id,title,category,goodsNo,priceCents,description,instructions,active
      FROM custom_products ORDER BY createdAt DESC`).all<{
        id:string;title:string;category:string;goodsNo:string;priceCents:number;description:string;instructions:string;active:number;
      }>();
    const custom=customStock.results.map(row=>({...row,active:!!row.active}));
    const gemini = await getGeminiOffer(env.DB, Date.now());
    const plus = await activeProduct(env, "vietnamPlus30");
    const products = [
      { key: codexPhone.id, category: "GPT 接码", title: codexPhone.title, priceCents: codexPhone.priceCents,
        supplier: leadxusProduct(codexPhone.id)?.id,
        sales: sales.results.filter(x => x.product === "gpt" && x.supplierPlan === codexPhone.id).reduce((n,x) => n + x.sales,0) },
      { key: geminiPro.id, category: "Gemini", title: geminiPro.title, priceCents: gemini.unitPriceCents, supplier: leadxusProduct(geminiPro.id)?.id, sales: gemini.sold },
      ...custom.filter(p=>p.active).map(p=>({key:`custom:${p.id}`,editable:p,category:p.category || "其他商品",title:p.title,priceCents:p.priceCents,supplier:p.goodsNo || null,sales:sales.results.filter(x=>x.product === "gpt" && x.supplierPlan === `custom:${p.id}`).reduce((n,x)=>n+x.sales,0)})),
      { key: museOld.id, category: "Muse", title: museOld.title, priceCents: museOld.priceCents, supplier: null, sales: sales.results.filter(x => x.supplierPlan === museOld.id).reduce((n,x) => n + x.sales,0) },
      { key: muse310.id, category: "Muse", title: muse310.title, priceCents: muse310.priceCents, supplier: null, sales: sales.results.filter(x => x.supplierPlan === muse310.id).reduce((n,x) => n + x.sales,0) },
      { key:"museWarranty", category: "Muse", title: museWarrantyTitle, priceCents: accountPriceCents, supplier: null, sales: sales.results.filter(x => x.product === "muse" && x.supplierPlan === "museWarranty").reduce((n,x) => n + x.sales,0) },
      ...tokenPlans.map(p => ({ key:`token:${p.label}`, category: "Muse Token", title: `Muse Token · ${p.label}`, priceCents: p.amountCents, supplier: p.id === "300" ? motherCard.id : null, sales: sales.results.filter(x => x.product === "muse-token" && x.title === `Muse Token · ${p.label}`).reduce((n,x) => n + x.sales,0) })),
      ...activeGptProducts().map(([key,p]) => ({ key, category: key === "mailCom" ? "Mail.com" : key === "gmailAccount" ? "Gmail" : "GPT", title: p.title, priceCents: p.priceCents, supplier: (key === "vietnamPlus30" ? plus : leadxusProduct(key))?.id || p.goodsNo, sales: sales.results.filter(x => x.product === "gpt" && x.supplierPlan === key).reduce((n,x) => n + x.sales,0) })),
    ];
    const [inventory, history] = await env.DB.batch<Record<string, string | number | null>>([
      env.DB.prepare(`SELECT product, tradeNo, guideExpired,expiresOn, COUNT(*) AS available, COUNT(costCents) AS priced,
        SUM(costCents) AS total, MIN(costCents) AS low, MAX(costCents) AS high FROM guided_inventory
        WHERE orderId IS NULL AND batchOrderId IS NULL GROUP BY product,tradeNo ORDER BY MAX(createdAt) DESC,tradeNo`),
      env.DB.prepare(`WITH costs AS (
        SELECT CASE WHEN o.product='muse-token' THEN 'token:' || substr(o.title,length('Muse Token · ')+1)
                    ELSE o.supplierPlan END AS plan,
               ROUND(c.costCents*1.0/o.quantity) AS cents, o.completedAt AS recordedAt, o.id
        FROM order_procurement_cost c JOIN orders o ON o.id=c.orderId
        WHERE o.status='complete' AND c.source NOT IN ('provisional','fixed') AND c.costCents>=0 AND o.quantity>0
      ), ranked AS (
        SELECT *, ROW_NUMBER() OVER (PARTITION BY plan ORDER BY recordedAt DESC,id DESC) AS rn FROM costs
      ) SELECT plan,cents,recordedAt FROM ranked WHERE rn=1`),
    ]);
    const batches = inventory.results.map(row => ({
      product: String(row.product), tradeNo: String(row.tradeNo), available: Number(row.available),
      expired: !!row.guideExpired, expiresOn: row.expiresOn, priced: Number(row.priced), total:Number(row.total), low: row.low, high: row.high,
    }));
    const remaining = new Set(batches);
    const lastCosts = new Map(history.results.map(row => [row.plan, row]));
    const policies=await supplyMap(env);
    const holds = await saleHolds(env.DB);
    const priceOverrides = await priceOverrideMap(env.DB);
    const catalog = products.map(product => {
      const effectivePrice = product.key.startsWith("custom:") ? product.priceCents : (priceOverrides.get(product.key) ?? product.priceCents);
      const rule=policies.get(product.key);
      const enabled=hasUpstream(product.key) && upstreamOn(product.key,rule);
      const connected = enabled && (product.key === token300Key || !!leadxusProduct(product.key));
      const local = product.key === token30Key || product.key === "museWarranty" || product.key === museOld.id || product.key === "mailCom";
      const keys = catalogStockKeys(product.key);
      const stock = batches.filter(batch => keys.includes(batch.product));
      stock.forEach(batch => remaining.delete(batch));
      const usable = stock.filter(b=>!b.expired);
      const prices = usable.flatMap(batch => [batch.low, batch.high]).filter((v): v is number => typeof v === "number");
      return {
        ...product,
        priceCents: effectivePrice,
        saleState: holds[product.key] ?? "normal",
        fulfillment: connected ? "leadxus" : local ? "inventory" : product.key.startsWith("token:") ? "recharge" : "manual",
        batches: stock,
        inventory: stock.length ? {
          available: usable.reduce((n,b) => n+b.available,0),
          priced: usable.reduce((n,b) => n+b.priced,0),
          total:usable.reduce((n,b)=>n+b.total,0),
          low: prices.length ? Math.min(...prices) : null,
          high: prices.length ? Math.max(...prices) : null,
        } : null,
        upstreamEnabled:hasUpstream(product.key)?enabled:null,
        provisionalUnitCents:rule?.unitCents, fixedCost:!!rule?.fixedCost,
        supplier:product.key==="museWarranty" && enabled ? leadxusProduct(product.key)?.id : product.supplier,
        lastCost: connected || product.key==="museWarranty" || !upstreamOn(product.key,rule) ? null : lastCosts.get(product.key) ?? null,
      };
    });
    const notes = await env.DB.prepare("SELECT productKey,note FROM owner_supply_notes").all<{productKey:string;note:string}>();
    const noteByKey = new Map(notes.results.map(row => [row.productKey,row.note]));
    const promotions = await activePromotions(env.DB);
    return json({ displayOrder:await displayOrder(env.DB), products: catalog.map(p=>({...p,promotion:promotions[p.key],sourceNote:noteByKey.get(p.key) ?? ""})), inactive: custom.filter(p=>!p.active).map(p=>({...p,sourceNote:noteByKey.get("custom:"+p.id) ?? ""})), otherBatches: [...remaining] }, 200, { "Cache-Control": "private, no-store" });
  }
  if (path === "/api/admin/hongyun" && request.method === "POST") {
    await limit(env, request, "hongyun", 60, 60);
    const input = await body(request, 1024);
    const key = str(input.key, 160) || env.HONGYUN_API_KEY || "";
    try {
      const message = await hongyun(key, input);
      return json({ message }, 200, {"Cache-Control":"private, no-store"});
    } catch (error) {
      if (error instanceof HongyunError) throw new HttpError(400, error.message);
      throw new HttpError(502, "鸿运响应未确认。如已提交测试，请使用原单号查单");
    }
  }
  if (path === "/api/admin/catalog-suppliers" && request.method === "POST") {
    const key = str((await body(request)).key, 80);
    if (!upstreamOn(key,(await supplyMap(env)).get(key))) return json({quantity:1,items:[]});
    const resellerProduct = key === token300Key ? motherCard : await activeProduct(env, key);
    if (resellerProduct) {
      const credential = env.LEADXUS_RESELLER_API_KEY;
      const entry = { goodsNo: resellerProduct.id, quoteQuantity: 1, name: "label" in resellerProduct ? "Leadxus · " + resellerProduct.label : "Leadxus", priority: "待核实", unitPrice: null as number | null, total: null as number | null, stock: null as number | null, available: false, usd: null as string | null, quoteMessage: "" };
      if (!leadxusConfigured(credential)) return json({ quantity: 1, items: [{ ...entry, quoteMessage: "货源凭证尚未配置" }] });
      try {
        const quote = await leadxusListing(credential, resellerProduct.id);
        if (key === token300Key && !validMotherQuote(quote,1)) {
          return json({quantity:1,items:[{...entry,usd:quote.usd,quoteMessage:"规格变更或超出每张 $0.55 的采购上限"}]});
        }
        return json({ quantity: 1, items: [{ ...entry, stock: quote.outOfStock ? 0 : null, variantId: quote.variantId, productAvailable: quote.productAvailable, variantAvailable: quote.variantAvailable, priority: quote.available ? "首选" : quote.outOfStock ? "上游缺货" : "暂不可采购", available: quote.available, unitPrice: quote.total, total: quote.total, usd: quote.usd, quoteMessage: quote.available ? "有货，供应商未提供库存数量" : quote.outOfStock ? "Leadxus 返回缺货，补货后可重新询价" : "API 暂不可采购，价格仅供参考" }] });
      } catch (error) {
        const unavailable = error instanceof LeadxusError && error.code === "PRODUCT_UNAVAILABLE";
        return json({ quantity: 1, items: [{ ...entry, priority: unavailable ? "缺货" : entry.priority, stock: unavailable ? 0 : null, quoteMessage: unavailable ? "缺货" : "暂未取得报价，请重试" }] });
      }
    }
    let goods: readonly string[] = [], quantity = 1;
    if (key.startsWith("custom:")) { const custom=await env.DB.prepare("SELECT goodsNo FROM custom_products WHERE id=? AND active=1").bind(key.slice(7)).first<{goodsNo:string}>(); if (custom?.goodsNo) goods=[custom.goodsNo]; }
    else if (key === "mailCom") { goods = ["G24433963"]; quantity = 10; }
    else if (key === "museBasic") goods = [MUSE_BASIC_SUPPLIER.goodsNo,...(SUPPLIER_BACKUPS.museBasic || [])];
    else if (key.startsWith("token:")) throw new HttpError(410,"Muse Token 为手工充值，没有货源采购。");
    else if (Object.hasOwn(GPT_SUPPLIER_PRODUCTS,key) && key !== "halfPriceAccount") { const plan = GPT_SUPPLIER_PRODUCTS[key as keyof typeof GPT_SUPPLIER_PRODUCTS]; goods = [plan.goodsNo, ...(SUPPLIER_BACKUPS[key] || [])]; }
    if (!goods.length || !Number.isInteger(quantity) || quantity < 1) throw new HttpError(400,"商品不存在");
    const items = await Promise.all(goods.map(async (goodsNo,index) => {
      const quoteQuantity = goodsNo === "G88230690" ? 3 : quantity;
      const entry = {goodsNo, quoteQuantity, name:supplierNames[goodsNo] || "名称待核实", priority:index === 0 ? "首选" : `备用 ${index}`, unitPrice:null as number|null, total:null as number|null, stock:null as number|null, balanceEnough:null as boolean|null, quoteCode:null as number|null, quoteMessage:""};
      if (!env.SUPPLIER_APP_ID || !env.SUPPLIER_SECRET) return entry;
      try { const result = await supplierRequest({appId:env.SUPPLIER_APP_ID,secret:env.SUPPLIER_SECRET},"purchase","quotePrice",{goods_no:goodsNo,quantity:quoteQuantity}, 8000) as {code:number;msg?:string;message?:string;data?:{unit_price?:number;total_amount?:number;available_quantity?:number;balance_enough?:boolean}}; if(result.code !== 1 || !result.data) return {...entry,quoteCode:typeof result.code === "number" ? result.code : null,quoteMessage:safeSupplierMessage(result.msg || result.message)};
        const unit=result.data.unit_price, total=result.data.total_amount, stock=result.data.available_quantity, balanceEnough=result.data.balance_enough;
        return {...entry,unitPrice:typeof unit === "number" && Number.isFinite(unit) && unit >= 0 ? unit : null,total:typeof total === "number" && Number.isFinite(total) && total >= 0 ? total : null,stock:typeof stock === "number" && Number.isFinite(stock) && stock >= 0 ? stock : null,balanceEnough:typeof balanceEnough === "boolean" ? balanceEnough : null};
      } catch { return {...entry,quoteMessage:"暂未取得报价，请重试"}; }
    }));
    const price = (item: typeof items[number]) => item.stock === null || item.stock <= 0 || item.total === null || item.total <= 0 ? Infinity : item.total / item.quoteQuantity;
    items.sort((a,b) => price(a)-price(b));
    let ranked=0;
    return json({quantity,items:items.map(item=>({...item,priority:price(item) === Infinity ? (item.stock === 0 ? "缺货" : "待核实") : ranked++ === 0 ? "首选" : `备用 ${ranked-1}`}))});
  }
  if (path === "/api/admin/email-bridge-match" && request.method === "POST") {
    const candidate = str((await body(request)).url, 500);
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(candidate)) throw new HttpError(400, "请粘贴完整的网页应用网址，网址应以 /exec 结尾");
    if (!env.GMAIL_SCRIPT_URL) throw new HttpError(503, "线上尚未配置邮件桥接地址");
    return json({matches: same(candidate, env.GMAIL_SCRIPT_URL.trim())});
  }
  if (path === "/api/admin/email-status" && request.method === "GET") {
    const [buyerDelivery, attachments] = await Promise.all([hasBuyerDelivery(env), hasAttachmentDelivery(env)]);
    return json({ configured: hasEmailConfig(env), buyerDelivery, attachments, provider: env.GMAIL_SCRIPT_URL && env.GMAIL_SCRIPT_TOKEN ? "gmail" : env.RESEND_API_KEY ? "resend" : "none" });
  }
  if (path === "/api/admin/email-test" && request.method === "POST") {
    if (!hasEmailConfig(env)) throw new HttpError(503, "邮件服务尚未配置");
    try { await sendEmail(env, `muse-email-test-${crypto.randomUUID()}`, "Muse 商店邮件提醒测试", "<p>邮件提醒已成功连接。新订单和买家付款反馈将自动发送到此邮箱。</p>", "邮件提醒已成功连接。新订单和买家付款反馈将自动发送到此邮箱。"); }
    catch { throw new HttpError(502, "邮件测试失败，请检查 Gmail 脚本部署地址和令牌，或 Resend API Key"); }
    return json({ ok: true });
  }
  if (path === "/api/admin/push-key" && request.method === "GET") {
    if (!env.PUSH_PUBLIC_KEY || !env.PUSH_PRIVATE_KEY) throw new HttpError(503, "手机推送尚未配置");
    return json({ publicKey: env.PUSH_PUBLIC_KEY });
  }
  if (path === "/api/admin/push-subscribe" && request.method === "POST") {
    if (!env.PUSH_PUBLIC_KEY || !env.PUSH_PRIVATE_KEY) throw new HttpError(503, "手机推送尚未配置");
    const subscription = pushSubscription((await body(request)).subscription);
    if (!subscription) throw new HttpError(400, "手机推送订阅无效");
    const existing = await env.DB.prepare("SELECT endpoint FROM push_subscriptions WHERE endpoint=?").bind(subscription.endpoint).first();
    const count = await env.DB.prepare("SELECT COUNT(*) AS total FROM push_subscriptions").first<{ total: number }>();
    if (!existing && (count?.total || 0) >= 5) throw new HttpError(409, "已连接 5 台设备，请联系支持清理旧设备");
    await env.DB.prepare("INSERT INTO push_subscriptions(endpoint,subscription,createdAt) VALUES(?,?,?) ON CONFLICT(endpoint) DO UPDATE SET subscription=excluded.subscription")
      .bind(subscription.endpoint, JSON.stringify(subscription), Date.now()).run();
    const enabled = await env.DB.prepare("SELECT 1 FROM security_push_devices WHERE endpoint=?").bind(subscription.endpoint).first();
    return json({ ok:true, security:!!enabled });
  }
  if (path === "/api/admin/security-push" && request.method === "POST") {
    const input = await body(request);
    const endpoint = str(input.endpoint,2048);
    if (!endpoint || typeof input.enabled !== "boolean") throw new HttpError(400,"请选择本机提醒方式");
    if (input.enabled) {
      const device = await env.DB.prepare("SELECT endpoint FROM push_subscriptions WHERE endpoint=?").bind(endpoint).first();
      if (!device) throw new HttpError(409,"请先开启本机手机推送");
      await env.DB.prepare("INSERT OR IGNORE INTO security_push_devices(endpoint) VALUES(?)").bind(endpoint).run();
    } else {
      await env.DB.prepare("DELETE FROM security_push_devices WHERE endpoint=?").bind(endpoint).run();
    }
    return json({security:input.enabled});
  }
  if (path === "/api/admin/push-test" && request.method === "POST") {
    await limit(env, request, "push-test", 10, 3600);
    const endpoint = str((await body(request)).endpoint, 2048);
    const row = await env.DB.prepare("SELECT subscription FROM push_subscriptions WHERE endpoint=?").bind(endpoint).first<{ subscription: string }>();
    if (!row) throw new HttpError(404, "这台手机尚未开启推送");
    let subscription: PushSubscription | null;
    try { subscription=pushSubscription(JSON.parse(row.subscription)); } catch { subscription=null; }
    if (!subscription) throw new HttpError(409,"推送订阅数据无效，请重新开启手机推送（错误代码 SUBSCRIPTION）");
    let payload: Awaited<ReturnType<typeof buildPushPayload>>;
    try { payload=await buildPushPayload({data:JSON.stringify({title:"Muse 工作台测试提醒",body:"手机推送已连接，新订单会自动提醒。",tag:`test:${Date.now()}`}),options:{ttl:3600,urgency:"high"}},subscription,{subject:"https://musetoken.store/",publicKey:env.PUSH_PUBLIC_KEY!,privateKey:env.PUSH_PRIVATE_KEY!}); }
    catch { throw new HttpError(502,"推送加密或密钥配置异常（错误代码 PAYLOAD），请联系店主排查"); }
    let response:Response;
    try { response=await fetch(subscription.endpoint,{...payload,redirect:"manual"}); }
    catch (error) {
      const message=error instanceof Error ? error.message.toLowerCase() : "";
      const detail=/redirect/.test(message)?"REDIRECT":/timed? ?out|timeout/.test(message)?"TIMEOUT":/dns|resolve/.test(message)?"DNS":/tls|ssl|certificate/.test(message)?"TLS":/network connection lost|disconnected|connection reset/.test(message)?"CONNECTION":/fetch|network/.test(message)?"FETCH":"OTHER";
      throw new HttpError(502,`服务器连接推送服务失败（代码 NETWORK-${detail}），请联系店主排查`);
    }
    if (!response.ok) throw new HttpError(502,`推送服务拒绝了请求（状态码 ${response.status}），请联系店主排查`);
    return json({ ok: true });
  }
  if (path === "/api/admin/logout" && request.method === "POST") { await env.DB.prepare("DELETE FROM sessions WHERE hash=?").bind(await hash(adminSession(request))).run(); return json({ ok: true }, 200, { "Set-Cookie": cookieHeader(request, "", 0) }); }
  if (path === "/api/admin/security-notices" && request.method === "GET") {
    const rows = await env.DB.prepare("SELECT key,hits FROM rate_limits WHERE key IN ('incident:login','incident:purchase') AND expiresAt>?")
      .bind(Date.now()).all<{key:string;hits:number}>();
    const count = (kind:string) => rows.results.find(r=>r.key==="incident:"+kind)?.hits ?? 0;
    return json({login:count("login"),purchase:count("purchase")},200,{"Cache-Control":"private, no-store"});
  }
  if (path === "/api/admin/orders-updated" && request.method === "GET") {
    const latest = await env.DB.prepare("SELECT MAX(updatedAt) AS stamp FROM orders").first<{stamp:number|null}>();
    return json({stamp:latest?.stamp ?? 0});
  }
  if (path === "/api/admin/orders" && request.method === "GET") {
    await expire(env);
    const url = new URL(request.url); const search = str(url.searchParams.get("q")); const status = str(url.searchParams.get("status"), 20); const page = Math.max(0, Math.min(100000, Number(url.searchParams.get("page")) || 0));
    const telegramRef = url.searchParams.get("telegramRef");
    const today = businessDay(Date.now());
    const days = url.searchParams.get("days") === "30" ? 30 : 1;
    const review = reviewRange(status);
    if (review && !owner) throw new HttpError(403, "仅店主可查看利润明细");
    const specialStage = !!review || status === "attention" || status === "delivery" || status === "christmas";
    const where = "WHERE (?='' OR code=? OR id=? OR target LIKE ? ESCAPE '\\') AND (?='' OR status=?)";
    const filters = where + (review ? reviewFilter : "") +
      (status === "christmas" ? " AND (christmasGift=1 OR partnerGift=1) AND paidAt IS NOT NULL" : "") +
      (telegramRef === null ? "" : " AND id=(SELECT orderId FROM telegram_order_messages WHERE ref=?)") +
      (status === "attention" ? " AND id IN (SELECT id FROM telegram_order_status WHERE stage IN ('purchase_unknown','mail_unknown','stock_issue'))" : "") +
      (status === "delivery" ? " AND id IN (SELECT id FROM telegram_order_status WHERE status='processing' AND stage NOT IN ('purchase_unknown','mail_unknown','stock_issue'))" : "");
    const values: (string | number)[] = [search, search, search, `%${search.replace(/[\\%_]/g, "\\$&")}%`, specialStage ? "" : status, status];
    if (review) values.push(...review);
    if (telegramRef !== null) values.push(/^[0-9a-f]{32}$/.test(telegramRef) ? telegramRef : "");
    const [rows, counts, summaries, business, supply, notes, revision, profit] = await env.DB.batch<Record<string, string | number | null>>([
      env.DB.prepare(`SELECT id,code,product,title,amountCents,target,contactEmail,supplierPlan,supplierProvider,quantity,method,status,createdAt,expiresAt,reportedAt,paidAt,completedAt,reference,updatedAt,christmasGift,partnerGift,
        CASE WHEN status='processing' AND ${owner ? 1 : 0} THEN (${canCancelConfirmation}) ELSE 0 END AS canCancelConfirmation,
        (SELECT status FROM delivery_emails WHERE orderId=orders.id) AS manualMailStatus,
        CASE WHEN status='processing' AND ${owner ? 1 : 0} THEN (SELECT id FROM delivery_history
          WHERE orderId=orders.id AND state IN ('unknown','not_sent') ORDER BY rowid DESC LIMIT 1) END AS manualAttempt,
        (SELECT MAX(ts) FROM (SELECT contactedAt AS ts FROM telegram_order_messages WHERE orderId=orders.id UNION ALL SELECT createdAt FROM audit WHERE orderId=orders.id AND action='contact_buyer')) AS contactedAt,(SELECT sentAt FROM delivery_emails WHERE orderId=orders.id) AS emailSentAt,(SELECT sendCount FROM delivery_emails WHERE orderId=orders.id) AS emailSendCount,(SELECT state FROM supplier_fulfillment WHERE orderId=orders.id) AS supplierState,(SELECT tradeNo FROM supplier_fulfillment WHERE orderId=orders.id) AS supplierTradeNo,(SELECT goodsNo FROM order_procurement_cost WHERE orderId=orders.id) AS costGoodsNo,(SELECT supplierName FROM order_procurement_cost WHERE orderId=orders.id) AS costSupplierName,(SELECT costCents FROM order_procurement_cost WHERE orderId=orders.id) AS costCents,(SELECT source FROM order_procurement_cost WHERE orderId=orders.id) AS costSource,(SELECT reason FROM agent_self_orders WHERE orderId=orders.id) AS selfReason,(SELECT g.name FROM agent_self_orders so JOIN agents g ON g.id=so.promoterId WHERE so.orderId=orders.id) AS selfPromoter,(SELECT agentId FROM agent_order_attribution WHERE orderId=orders.id) AS agentId,(SELECT g.name FROM agent_order_attribution a JOIN agents g ON g.id=a.agentId WHERE a.orderId=orders.id) AS agentName,(SELECT commissionCents FROM agent_order_commissions WHERE orderId=orders.id) AS commissionCents,(SELECT ruleVersion FROM agent_order_attribution WHERE orderId=orders.id) AS commissionRuleVersion,(SELECT state FROM commission_controls WHERE orderId=orders.id) AS commissionControlState FROM orders ${filters} ORDER BY createdAt DESC LIMIT 50 OFFSET ?`).bind(...values, page * 50),
      env.DB.prepare(`SELECT COUNT(*) AS total FROM orders ${filters}`).bind(...values),
      env.DB.prepare("SELECT COUNT(*) AS total, COUNT(CASE WHEN christmasGift=1 THEN paidAt END) AS gifts, COUNT(CASE WHEN partnerGift=1 THEN paidAt END) AS partnerGifts, COALESCE(SUM(status='reported'),0) AS awaiting, COALESCE(SUM(status='processing'),0) AS processing, COALESCE(SUM(status='complete'),0) AS completed, COALESCE(SUM(CASE WHEN paidAt IS NOT NULL THEN amountCents ELSE 0 END),0) AS revenueCents, COALESCE(SUM(CASE WHEN paidAt>=? THEN amountCents ELSE 0 END),0) AS todayCents FROM orders").bind(Math.floor((Date.now() + 8 * 3600000) / 86400000) * 86400000 - 8 * 3600000),
      env.DB.prepare(`SELECT COUNT(*) AS total, COALESCE(SUM(status='complete'),0) AS completed,
        COALESCE(SUM(CASE WHEN paidAt IS NOT NULL THEN amountCents ELSE 0 END),0) AS revenueCents,
        COALESCE(SUM(CASE WHEN paidAt>=? THEN amountCents ELSE 0 END),0) AS todayCents FROM business_orders`)
        .bind(today),
      env.DB.prepare("SELECT productKey,upstream,unitCents FROM product_supply"),
      env.DB.prepare("SELECT productKey,note FROM owner_supply_notes WHERE note<>''"),
      env.DB.prepare("SELECT COALESCE(MAX(updatedAt),0) AS stamp FROM orders"),
      ...(owner ? [profitQuery(env.DB,today,days)] : []),
    ]);
    const count = counts.results[0], summary = summaries.results[0];
    const policies = new Map((supply.results as Supply[]).map(row => [row.productKey, row]));
    const privateNotes = new Map(notes.results.map(item => [item.productKey, item.note]));
    return json({ orders: rows.results.map(row=>{
      const key=supplyKey(row.supplierPlan as string|null,String(row.title));
      return {...row,sourceNote:privateNotes.get(key),upstreamEnabled:hasUpstream(key)?upstreamOn(key,policies.get(key)):null};
    }), count, summary, business:business.results[0], page, stamp:revision.results[0]?.stamp,
      ...(profit ? { dailyProfit: profitDays(profit.results,today,days) } : {}) });
  }
  if (path === "/api/admin/visits" && request.method === "GET") {
    const now = Date.now(), day = Math.floor((now + 8 * 3600000) / 86400000) * 86400000 - 8 * 3600000;
    const [summary,recent] = await env.DB.batch([
      env.DB.prepare("SELECT COUNT(*) AS total, COALESCE(SUM(createdAt>=?),0) AS today, COALESCE(SUM(createdAt>=?),0) AS last7Days FROM visits").bind(day,now-7*86400000),
      env.DB.prepare(`SELECT v.page,v.source,v.device,v.createdAt,t.platform,t.channel,t.campaign,t.evidence,
        t.agentId IS NOT NULL AS referral,a.source AS reportedSource
        FROM visits v LEFT JOIN traffic_visits t ON t.id=v.id
        LEFT JOIN traffic_source_answers a ON a.visitId=v.id ORDER BY v.createdAt DESC LIMIT 50`),
    ]);
    return json({summary:summary.results[0],recent:recent.results});
  }
  if (path === "/api/admin/skin" && request.method === "POST") {
    const { skin, revision } = await body(request);
    if (!isSiteSkin(skin) || typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 1) {
      throw new HttpError(400, "请选择可用皮肤并重新读取设置");
    }
    const updated = await env.DB.prepare("UPDATE site_skin SET skin=?, revision=revision+1 WHERE id=1 AND revision=? RETURNING skin, revision")
      .bind(skin, revision).first<SkinSetting>();
    if (!updated) throw new HttpError(409, "另一台设备已修改皮肤，请重新读取后再应用");
    return json(updated);
  }
  if (path === "/api/admin/navigation" && request.method === "GET") return json(await tabOrder(env));
  if (path === "/api/admin/navigation" && request.method === "POST") {
    const tabs=orderedTabs((await body(request)).tabs);
    if (!tabs) throw new HttpError(400,"请保留全部商品分类且不要重复");
    await env.DB.prepare("INSERT OR REPLACE INTO store_navigation(id,tabs) VALUES(1,?)").bind(JSON.stringify(tabs.map(t=>t.id))).run();
    return json({ok:true});
  }
  if (path === "/api/admin/announcement" && request.method === "GET") {
    return json({ announcement: await readSiteAnnouncement(env.DB) });
  }
  if (path === "/api/admin/announcement" && request.method === "POST") {
    const saved = await saveSiteAnnouncement(env.DB, await body(request));
    return json({ ok: true, announcement: saved });
  }
  if(path==="/api/admin/plus-stock" && ["GET","POST"].includes(request.method)) return plusStock(env,request,owner);
  if (path === "/api/admin/manual-template") {
    if (request.method === "GET") return json({template:await manualTemplate(env)});
    if (request.method === "POST") return saveManualTemplate(env,await body(request));
  }
  if (path === "/api/admin/tutorial" && request.method === "GET") {
    const row = await env.DB.prepare("SELECT title,blocks,updatedAt FROM tutorials WHERE id='muse-account'").first<{ title: string; blocks: string; updatedAt: number }>();
    return json(row ? { title: row.title, blocks: JSON.parse(row.blocks), updatedAt: row.updatedAt } : { title: "Muse 成品账号使用教程", blocks: [], updatedAt: null });
  }
  if (path === "/api/admin/tutorial" && request.method === "POST") {
    const input = await body(request), title = str(input.title, 100), blocks = validateTutorial(input.blocks);
    if (!title) throw new HttpError(400, "请填写教程标题");
    const now = Date.now();
    await env.DB.prepare("INSERT INTO tutorials(id,title,blocks,updatedAt) VALUES('muse-account',?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,blocks=excluded.blocks,updatedAt=excluded.updatedAt")
      .bind(title, JSON.stringify(blocks), now).run();
    return json({ ok: true, title, blocks, updatedAt: now });
  }
  if (path === "/api/admin/tutorial-image" && request.method === "POST") {
    const mime = request.headers.get("Content-Type")?.split(";")[0].toLowerCase();
    if (!mime || !["image/png", "image/jpeg", "image/webp"].includes(mime)) throw new HttpError(415, "请上传 PNG、JPG 或 WebP 图片");
    const bytes = await readImage(request);
    const png = mime === "image/png" && bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((b, i) => bytes[i] === b);
    const jpeg = mime === "image/jpeg" && bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
    const webp = mime === "image/webp" && bytes.length >= 12 && new TextDecoder().decode(bytes.slice(0, 4)) === "RIFF" && new TextDecoder().decode(bytes.slice(8, 12)) === "WEBP";
    if (!(png || jpeg || webp)) throw new HttpError(400, "图片文件无效");
    const count = await env.DB.prepare("SELECT COUNT(*) AS total FROM tutorial_images").first<{ total: number }>();
    if ((count?.total || 0) >= 100) throw new HttpError(409, "教程图片已达上限，请联系支持清理旧图片");
    let binary = ""; for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    const id = crypto.randomUUID();
    await env.DB.prepare("INSERT INTO tutorial_images(id,mime,data,createdAt) VALUES(?,?,?,?)").bind(id, mime, btoa(binary), Date.now()).run();
    return json({ url: `https://musetoken.store/api/tutorial-images/${id}` }, 201);
  }
  if (path === "/api/admin/delivery-files" && request.method === "GET") {
    const orderId = str(new URL(request.url).searchParams.get("orderId"), 64);
    const order = await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(orderId).first<Row>();
    if (!order || (order.product === "muse-token" && !order.contactEmail)) throw new HttpError(404, "订单不存在");
    const rows = await env.DB.prepare("SELECT id,name,mime,size,uploadedBytes FROM delivery_files WHERE orderId=? AND uploadedBytes=size ORDER BY createdAt").bind(orderId).all();
    const sourceNote = (await env.DB.prepare("SELECT note FROM owner_supply_notes WHERE productKey=?")
      .bind(order.supplierPlan ?? "museWarranty").first<{note:string}>())?.note ?? "";
    const resellerProduct = order.supplierProvider === "leadxus" ? await activeProduct(env, order.supplierPlan) : undefined;
    if (resellerProduct) return json({ sourceNote, files: rows.results, sources: [{ goodsNo: resellerProduct.id, instructions: resellerProduct.instructions }] });
    const goods = order.product === "gpt" ? (order.supplierPlan?.startsWith("custom:") ? [order.customGoodsNo || "手工交付"] : inventoryProducts(order).map(value => value.slice(4))) : [];
    return json({ sourceNote, files: rows.results, sources: goods.map(goodsNo => ({ goodsNo, instructions: order.supplierPlan?.startsWith("custom:") ? (order.customInstructions || "请填写交付说明") : goodsNo === "G88230690" ? gmailBackupGuide : goodsNo === "G30430004" ? gmailAccountGuide : goodsNo === "G82369242" ? vietnamPlusGuide : goodsNo === "G94215456" ? plus15NewGuide : goodsNo === "G39595340" ? plusAccountGuide : goodsNo === "G42078548" ? freeAccountGuide : goodsNo === "G95786160" ? newQualificationGuide : goodsNo === "G63757710" ? supplier637Guide : goodsNo === "G88655555" ? qualificationGuide : "" })) });
  }
  if (path === "/api/admin/delivery-file/start" && request.method === "POST") {
    const metadata=request.headers.get("X-Delivery-File");
    let input:Record<string,unknown>;
    if(metadata!==null){
      try {
        input=JSON.parse(decodeURIComponent(metadata));
        if(!input || typeof input!=="object")throw new Error();
      } catch {throw new HttpError(400,"附件信息无效");}
    }else input=await body(request);
    const orderId = str(input.orderId, 64), name = str(input.name, 120).replace(/[\\/\x00-\x1f]/g, "_");
    const mime = str(input.mime, 50), size = Number(input.size);
    if (!name || !fileTypes.has(mime) || !Number.isInteger(size) || size < 1 || size > maxFileBytes) throw new HttpError(400, "请选择 15 MB 以内的图片或视频");
    const order = await env.DB.prepare("SELECT product,status,paidAt,contactEmail FROM orders WHERE id=?").bind(orderId).first<{ product: string; contactEmail:string|null; status: string; paidAt:number|null }>();
    if (!order || (order.product === "muse-token" && !order.contactEmail) || !order.paidAt || !["processing", "complete"].includes(order.status)) throw new HttpError(409, "请先核实收款");
    // A small image can be persisted in one round trip. Reserve quota atomically across parallel uploads.
    const first=metadata===null?null:await readFileChunk(request);
    if(first && first.length!==Math.min(size,chunkBytes))throw new HttpError(400,"附件分片长度错误");
    const id=crypto.randomUUID();
    const [created]=await env.DB.batch([
      env.DB.prepare(`INSERT INTO delivery_files(id,orderId,name,mime,size,createdAt,uploadedBytes)
        SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*)<4 AND COALESCE(SUM(size),0)+?<=? FROM delivery_files WHERE orderId=?)`)
        .bind(id,orderId,name,mime,size,Date.now(),first?.length??0,size,maxMailBytes,orderId),
      ...(first?[env.DB.prepare("INSERT INTO delivery_file_chunks(fileId,part,data) SELECT id,0,? FROM delivery_files WHERE id=?")
        .bind(base64(first),id)]:[]),
    ]);
    if(!created.meta.changes) throw new HttpError(413,"这笔订单的附件储存已满，请删除不用的附件");
    return json({ id, chunkBytes }, 201);
  }
  const chunkMatch = path.match(/^\/api\/admin\/delivery-file\/([a-f0-9-]{36})\/(\d+)$/);
  if (chunkMatch && request.method === "POST") {
    const id = chunkMatch[1], part = Number(chunkMatch[2]);
    const file = await env.DB.prepare("SELECT * FROM delivery_files WHERE id=?").bind(id).first<DeliveryFile>();
    if (!file || !Number.isInteger(part) || part !== Math.floor(file.uploadedBytes / chunkBytes) || file.uploadedBytes >= file.size) throw new HttpError(409, "附件上传顺序错误，请重新选择文件");
    const bytes = await readFileChunk(request);
    if (bytes.length !== Math.min(chunkBytes, file.size - file.uploadedBytes)) throw new HttpError(400, "附件分片长度错误");
    await env.DB.batch([
      env.DB.prepare("INSERT INTO delivery_file_chunks(fileId,part,data) VALUES(?,?,?)").bind(id, part, base64(bytes)),
      env.DB.prepare("UPDATE delivery_files SET uploadedBytes=uploadedBytes+? WHERE id=? AND uploadedBytes=?").bind(bytes.length, id, file.uploadedBytes),
    ]);
    return json({ ok: true, uploadedBytes: file.uploadedBytes + bytes.length });
  }
  if (path === "/api/admin/delivery-file/remove" && request.method === "POST") {
    const id = str((await body(request)).id, 64);
    await env.DB.batch([
      env.DB.prepare("DELETE FROM delivery_file_chunks WHERE fileId=?").bind(id),
      env.DB.prepare("DELETE FROM delivery_files WHERE id=?").bind(id),
    ]);
    return json({ ok: true });
  }
  if (path === "/api/admin/inventory" && request.method === "GET") {
    const count = await env.DB.prepare("SELECT COUNT(*) AS available FROM current_inventory WHERE product='muse-7day' AND orderId IS NULL AND batchOrderId IS NULL").first<{ available: number }>();
    const basic = await env.DB.prepare("SELECT COUNT(*) AS available FROM inventory_cards WHERE product IN ('muse-basic-43844575','muse-basic-66668406') AND orderId IS NULL AND batchOrderId IS NULL").first<{ available: number }>();
    const groups=await env.DB.prepare("SELECT product,COUNT(*) AS available FROM inventory_cards WHERE orderId IS NULL AND batchOrderId IS NULL AND (product LIKE 'gpt:G%' OR product LIKE 'unlinked:G%') GROUP BY product ORDER BY product").all();
    return json({ available: count?.available || 0, basicAvailable: basic?.available || 0, gpt:groups.results });
  }
  if (path === "/api/admin/product-supply" && request.method === "POST") {
    const input=await body(request), key=str(input.key,150);
    await stockTemplate(env,key);
    const now=Date.now();
    if (input.action==="upstream") {
      if (!hasUpstream(key) || typeof input.enabled!=="boolean") throw new HttpError(400,"该商品没有可切换的采购接口");
      await env.DB.prepare(`INSERT INTO product_supply(productKey,upstream,updatedAt) VALUES(?,?,?)
        ON CONFLICT(productKey) DO UPDATE SET upstream=excluded.upstream,updatedAt=excluded.updatedAt`)
        .bind(key,Number(input.enabled),now).run();
    } else if (input.action==="cost" && input.unitCents!==undefined) {
      const cents=unitCost(input.unitCents);
      await env.DB.prepare(`INSERT INTO product_supply(productKey,unitCents,updatedAt,fixedCost) VALUES(?,?,?,?)
        ON CONFLICT(productKey) DO UPDATE SET unitCents=excluded.unitCents,updatedAt=excluded.updatedAt,fixedCost=excluded.fixedCost`)
        .bind(key,cents,now,Number(cents!=null)).run();
    } else if (input.action==="all-batches") {
      const cents=unitCost(input.unitCents);
      if (cents==null) throw new HttpError(400,"请填写每份库存成本");
      const products=catalogStockKeys(key);
      const placeholders=products.map(()=>"?").join(",");
      const saved=await env.DB.prepare(`UPDATE inventory_cards SET costCents=? WHERE product IN (${placeholders})
        AND orderId IS NULL AND batchOrderId IS NULL`).bind(cents,...products).run();
      if (!saved.meta.changes) throw new HttpError(409,"暂无可修改的未分配库存，请刷新");
      return json({updated:saved.meta.changes});
    } else if (input.action==="batch") {
      const {product,tradeNo}=input;
      const cents=unitCost(input.unitCents);
      if (cents==null || typeof product!=="string" || !catalogStockKeys(key).includes(product) || typeof tradeNo!=="string")
        throw new HttpError(400,"请核对商品、批次和单价");
      const saved=await env.DB.prepare(`UPDATE inventory_cards SET costCents=? WHERE product=? AND tradeNo=?
        AND orderId IS NULL AND batchOrderId IS NULL`).bind(cents,product,tradeNo).run();
      if (!saved.meta.changes) throw new HttpError(409,"暂无可修改的未分配库存，请刷新");
      return json({updated:saved.meta.changes});
    } else throw new HttpError(400,"无效的商品设置");
    return json({ok:true});
  }
  if (path === "/api/admin/product-stock" && request.method === "POST") return manageStock(env,request);
  if (path === "/api/admin/inventory-delete" && request.method === "POST") return deleteStockCards(env,request);
  if (path === "/api/admin/inventory-cards" && request.method === "POST") {
    const { product, tradeNo } = await body(request);
    if (typeof product !== "string" || !product || typeof tradeNo !== "string") {
      throw new HttpError(400, "请选择库存批次");
    }
    const rows = await env.DB.prepare(`SELECT id,card FROM inventory_cards
      WHERE product=? AND tradeNo=? AND orderId IS NULL AND batchOrderId IS NULL
      ORDER BY createdAt,id`).bind(product, tradeNo).all<{ id: string; card: string }>();
    return json({ items: rows.results }, 200, { "Cache-Control": "private, no-store" });
  }
  if (path === "/api/admin/inventory-details" && request.method === "GET") {
    const rows = await env.DB.prepare("SELECT id,product,tradeNo,createdAt FROM inventory_cards WHERE orderId IS NULL AND batchOrderId IS NULL ORDER BY product,createdAt,id").all<{id:string;product:string;tradeNo:string;createdAt:number}>();
    const names: Record<string,string> = {[muse310.id]: muse310.title, [geminiInventory]: geminiPro.title, "muse-7day":"Muse 成品账号 · 7 天质保", "muse-basic-43844575":"Muse 成品账号 · 基础款", "muse-basic-66668406":"Muse 成品账号 · 基础款", "muse":"Muse 成品账号 · 旧库存"};
    for (const [plan, product] of Object.entries(GPT_SUPPLIER_PRODUCTS)) {
      names[`gpt:${product.goodsNo}`] = product.title;
      for (const backup of SUPPLIER_BACKUPS[plan] || []) names[`gpt:${backup}`] = `${product.title} · 备用货源`;
    }
    const items = rows.results.map(row => ({ ...row, title:names[row.product] || (row.product.startsWith("unlinked:") ? "未关联商品" : "未知商品"), goodsNo:row.product.includes(":") ? row.product.split(":")[1] : row.product === "muse-7day" ? MUSE_ACCOUNT_SUPPLIER.goodsNo : row.product === "muse-basic-66668406" ? "G66668406" : row.product === "muse-basic-43844575" ? "G43844575" : "", linked:!row.product.startsWith("unlinked:") }));
    return json({items},200,{"Cache-Control":"no-store"});
  }
  if (path === "/api/admin/gemini-inventory" && request.method === "POST") {
    const input = await body(request, 64000);
    const cards = [...new Set(str(input.cards, 20000).split(/\r?\n/).map(card => card.trim()).filter(Boolean))];
    if (!cards.length || cards.length > 50 || cards.some(card => card.length > 256)) throw new HttpError(400, "请每行填写一张卡密，每批 1 至 50 张");
    let redeemUrl: URL;
    try { redeemUrl = new URL(str(input.redeemUrl, 500)); }
    catch { throw new HttpError(400, "请填写可用的 HTTPS 兑换地址"); }
    if (redeemUrl.protocol !== "https:" || redeemUrl.username || redeemUrl.password) throw new HttpError(400, "请填写可用的 HTTPS 兑换地址");
    const now = Date.now(), batch = crypto.randomUUID();
    const statements = await Promise.all(cards.map(async card => env.DB.prepare(
      "INSERT OR IGNORE INTO inventory_cards(id,product,card,cardHash,tradeNo,instruction,createdAt,costCents) SELECT ?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM supplier_fulfillment WHERE card=?)"
    ).bind(crypto.randomUUID(), geminiInventory, card, await hash(card), batch, redeemUrl.href, now, unitCost(input.unitCents), card)));
    const added = (await env.DB.batch(statements)).reduce((n, entry) => n + entry.meta.changes, 0);
    return json({ added, skipped: cards.length - added });
  }
  if (path === "/api/admin/inventory-import" && request.method === "POST") {
    const input=await body(request), cents=unitCost(input.unitCents);
    const tradeNo = str(input.tradeNo, 128);
    if (!tradeNo) throw new HttpError(400, "请填写 16688 采购订单编号");
    if (!env.SUPPLIER_APP_ID || !env.SUPPLIER_SECRET) throw new HttpError(503, "货源接口尚未配置");
    const existing = await env.DB.prepare("SELECT orderId FROM supplier_fulfillment WHERE tradeNo=?").bind(tradeNo).first();
    if (existing) throw new HttpError(409, "这笔采购已关联商店订单，不能作为库存导入");
    let result: { code: number; data?: Record<string, unknown> };
    try { result = await supplierRequest({ appId: env.SUPPLIER_APP_ID, secret: env.SUPPLIER_SECRET }, "purchase", "query", { trade_no: tradeNo }) as typeof result; }
    catch { throw new HttpError(502, "查询采购订单失败，请稍后重试"); }
    const data = result.data;
    if (result.code !== 1 || !data || ![4, 5].includes(Number(data.status))) throw new HttpError(409, "采购订单尚未发货或无法查询");
    const goodsNo=String(data.goods_no || "");
    const gptGoods=new Set<string>([...Object.values(GPT_SUPPLIER_PRODUCTS).map(p=>p.goodsNo),...Object.entries(SUPPLIER_BACKUPS).filter(([key])=>key!=="museBasic").flatMap(([,values])=>values)]);
    if (!/^G\d+$/.test(goodsNo)) throw new HttpError(400,"采购单未返回有效商品编号，请核查。");
    const product=goodsNo===MUSE_ACCOUNT_SUPPLIER.goodsNo ? "muse-7day" : goodsNo==="G66668406" ? "muse-basic-66668406" : goodsNo==="G43844575" ? "muse-basic-43844575" : gptGoods.has(goodsNo) ? `gpt:${goodsNo}` : `unlinked:${goodsNo}`;
    const cards = Array.isArray(data.cards) ? data.cards : [];
    const unique = [...new Set(cards.map(value => typeof value === "object" && value !== null && "code" in value ? str(value.code, 4000) : "").filter(Boolean))];
    if (!unique.length) throw new HttpError(409, "采购订单未返回卡密");
    let added = 0;
    for (const card of unique) {
      const used = await env.DB.prepare("SELECT orderId FROM supplier_fulfillment WHERE card=? LIMIT 1").bind(card).first();
      if (used) continue;
      const rawInstruction=typeof data.instruction === "string" ? data.instruction.trim() : "";
      const instructions=goodsNo === "G43844575" ? muse438Guide : goodsNo === "G43844575" ? muse438Guide : goodsNo === "G66668406" ? muse666Guide : goodsNo === "G24433963" ? "这是 Mail.com 邮箱账号，交付格式为邮箱和密码。请前往 https://www.mail.com/ 登录。" : goodsNo === "G88230690" ? [gmailBackupGuide,rawInstruction].filter(Boolean).join("\n\n") : goodsNo === "G30430004" ? [gmailAccountGuide,rawInstruction].filter(Boolean).join("\n\n") : goodsNo === "G82369242" ? vietnamPlusGuide : goodsNo === "G94215456" ? [plus15NewGuide,rawInstruction].filter(Boolean).join("\n\n") : goodsNo === "G39595340" ? [plusAccountGuide,rawInstruction].filter(Boolean).join("\n\n") : goodsNo === "G42078548" ? freeAccountGuide : goodsNo === "G95786160" ? newQualificationGuide : goodsNo === "G63757710" ? supplier637Guide : goodsNo === "G88655555" ? qualificationGuide : goodsNo === "G17614190" ? [halfPriceTopupGuide,rawInstruction || "（兑换说明未提供）"].join("\n\n") : goodsNo === "G24324524" ? [visaTopupGuide,rawInstruction || "（兑换说明未提供）"].join("\n\n") : goodsNo === "G53967132" ? [philippinesSupplierGuide,rawInstruction || "（兑换说明未提供）"].join("\n\n") : goodsNo === "G19335525" ? rawInstruction || "（兑换说明未提供）" : rawInstruction;
      const saved = await env.DB.prepare("INSERT OR IGNORE INTO inventory_cards(id,product,card,cardHash,tradeNo,instruction,createdAt,costCents) VALUES(?,?,?,?,?,?,?,?)").bind(crypto.randomUUID(), product, card, await hash(card), tradeNo, instructions, Date.now(),cents).run();
      added += saved.meta.changes;
    }
    return json({ added, skipped: unique.length - added, goodsNo, linked:!product.startsWith("unlinked:") });
  }
  if (path === "/api/admin/delivery-history" && request.method === "GET") {
    const id = str(new URL(request.url).searchParams.get("orderId"), 64);
    const rows = await env.DB.prepare("SELECT text,state,createdAt FROM delivery_history WHERE orderId=? ORDER BY createdAt DESC LIMIT 100")
      .bind(id).all<{text:string;state:string;createdAt:number}>();
    const old = rows.results.some(r=>r.state==="sent") ? null : await env.DB.prepare("SELECT card,instruction,state,tradeNo FROM supplier_fulfillment WHERE orderId=? AND card IS NOT NULL").bind(id).first();
    const missing=await env.DB.prepare(`SELECT a.createdAt FROM audit a WHERE a.orderId=? AND a.action='contact_buyer'
      AND NOT EXISTS(SELECT 1 FROM delivery_history h WHERE h.orderId=a.orderId AND h.createdAt=a.createdAt AND h.state='contact_sent')
      ORDER BY a.createdAt DESC LIMIT 100`).bind(id).all<{createdAt:number}>();
    let mailError;
    if (missing.results.length) {
      const order=await env.DB.prepare("SELECT code,CASE WHEN product='muse-token' THEN contactEmail ELSE target END AS email FROM orders WHERE id=?")
        .bind(id).first<{code:string;email:string}>();
      const mailbox=order?.email ? await customerThreads(env,order.email) : null;
      const recovered=(mailbox?.messages ?? []).flatMap(m=>{
        if (m.direction!=="sent" || m.subject!==`Muse 商店订单消息 · ${order?.code}` ||
          typeof m.text!=="string" || !m.text.trim() || typeof m.date!=="number") return [];
        const createdAt=m.date;
        if (!missing.results.some(a=>Math.abs(a.createdAt-createdAt)<300000)) return [];
        return [{createdAt,text:m.text,state:"contact_archive"}];
      });
      rows.results.push(...recovered);
      rows.results.sort((a,b)=>b.createdAt-a.createdAt);
      if (recovered.length<missing.results.length) mailError=mailbox?.mailError || "部分旧沟通邮件未匹配到正文，请在客户邮件与订单或发件箱中按订单码核查。";
    }
    return json({ history: rows.results, legacy: old, mailError },200,{"Cache-Control":"no-store"});
  }
  if ((path === "/api/admin/token-quote" || path === "/api/admin/token-purchase") && request.method === "POST") {
    const id = str((await body(request)).id, 64);
    const order = await env.DB.prepare("SELECT product FROM orders WHERE id=?").bind(id).first<{product:string}>();
    if (!order || order.product !== "muse-token") throw new HttpError(404,"订单不存在");
    const task = await env.DB.prepare("SELECT state,tradeNo,card FROM supplier_fulfillment WHERE orderId=?").bind(id).first<{state:string;tradeNo:string|null;card:string|null}>();
    if (!task) throw new HttpError(410,"Muse Token 为手工充值，已停止货源采购。");
    return json({state:task.state,tradeNo:task.tradeNo,card:task.card});
  }
  if (path === "/api/admin/supplier-check" && request.method === "POST") {
    const input = await body(request);
    if (input.planId==="museAccount") throw new HttpError(409,"新号仅使用本店库存");
    if (typeof input.planId !== "string" || (input.planId !== "museAccount" && !Object.hasOwn(GPT_SUPPLIER_PRODUCTS, input.planId))) throw new HttpError(400, "商品不存在");
    if (!env.SUPPLIER_APP_ID || !env.SUPPLIER_SECRET) throw new HttpError(503, "16688 接口凭证尚未配置");
    await requireUpstream(env,input.planId);
    const plan = input.planId === "museAccount" ? MUSE_ACCOUNT_SUPPLIER : GPT_SUPPLIER_PRODUCTS[input.planId as keyof typeof GPT_SUPPLIER_PRODUCTS];
    try {
      const result = await supplierRequest({ appId: env.SUPPLIER_APP_ID, secret: env.SUPPLIER_SECRET }, "purchase", "quotePrice", { goods_no: plan.goodsNo, quantity: 1 }) as { code: number; data?: { total_amount?: number; unit_price?: number; fee?: number; balance_enough?: boolean; available_quantity?: number } };
      if (result.code !== 1 || !result.data) throw new Error("supplier_quote_failed");
      return json({ total: result.data.total_amount, unitPrice: result.data.unit_price, fee: result.data.fee, balanceEnough: result.data.balance_enough, stock: result.data.available_quantity });
    } catch { throw new HttpError(502, "货源询价失败，请检查接口配置"); }
  }
  if (path === "/api/admin/supplier-preview" && request.method === "POST") {
    const input=await body(request), order=await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(str(input.id,64)).first<Row>();
    if (order?.supplierPlan === muse310.id) throw new HttpError(409, "绝版号请核款后在 16688 手动采购，再使用手动发货。");
    if (!order || (!["gpt","muse"].includes(order.product) && !isMuseToken300(order) && input.stockOnly!==true) || order.status !== "processing") throw new HttpError(409,"请先核实收款并选择订单。");
    if (input.directPurchase===true) await requireUpstream(env,supplyKey(order.supplierPlan,order.title));
    if (input.directPurchase !== true) {
      const preview = await previewOwnerStock(env,order);
      if (preview) return preview;
    }
    if (order.supplierPlan==="museWarranty") {
      await requireUpstream(env,"museWarranty");
      if (order.supplierProvider!=="leadxus") throw new HttpError(409,"这笔新号订单仅使用本店库存");
    }
    if (order.supplierPlan === museOld.id) throw new HttpError(409,"老号暂无入库库存，请先入库或使用手动发货");
    if (input.stockOnly===true) throw new HttpError(409,"没有对应的手动入库卡密，未执行采购");
    if (isMuseToken300(order) || (order.supplierProvider === "leadxus" && order.supplierPlan !== geminiPro.id)) {
      if (!order.paidAt) throw new HttpError(409, "请先核实收款。");
      if (await readSupplierTask(env, order.id)) throw new HttpError(409, "已有采购记录，请刷新订单后继续查询。");
      const { key, product } = await leadxusSource(env, order);
      return json(await quoteLeadxusOrder(env, order, key, product.id));
    }
    if (order.supplierPlan === geminiPro.id) {
      if (order.paidAt === null || input.directPurchase === true) throw new HttpError(409, "请核实收款后从工作台确认发货方式");
      if (await readSupplierTask(env, order.id)) throw new HttpError(409, "已有交付记录，请刷新订单。");
      const stock = await env.DB.prepare("SELECT COUNT(*) AS count FROM current_inventory WHERE product=? AND orderId IS NULL AND batchOrderId IS NULL").bind(geminiInventory).first<{count:number}>();
      if ((stock?.count ?? 0) < order.quantity && order.supplierProvider === "leadxus") {
        const { key, product } = await leadxusSource(env, order);
        return json(await quoteLeadxusOrder(env, order, key, product.id));
      }
      if ((stock?.count ?? 0) < order.quantity) throw new HttpError(409, "本单需要 " + order.quantity + " 张兑换码，请先在工作台导入卡密和兑换地址，再从库存发货。");
      return json({ inventory: true, goodsNo: geminiPro.id, supplierName: "Gemini 卡密库存", quantity: order.quantity });
    }
    if (!env.SUPPLIER_APP_ID || !env.SUPPLIER_SECRET) throw new HttpError(503,"货源接口凭证尚未配置");
    if (await env.DB.prepare("SELECT orderId FROM supplier_fulfillment WHERE orderId=?").bind(order.id).first()) throw new HttpError(409,"已有采购记录，请刷新订单后继续查询。");
    if (order.supplierPlan === "mailCom" && order.quantity > 1) {
      const stock = await env.DB.prepare("SELECT COUNT(*) AS count FROM current_inventory WHERE product='gpt:G24433963' AND orderId IS NULL AND batchOrderId IS NULL").first<{ count: number }>();
      if ((stock?.count ?? 0) < order.quantity) throw new HttpError(409, "Mail.com 库存不足，请先导入足量卡密。");
      return json({ inventory: true, goodsNo: "G24433963", supplierName: "已导入库存", quantity: order.quantity });
    }
    const products=input.directPurchase === true || order.quantity > 1 ? [] : await fulfillmentInventoryProducts(env,order);
    for (const product of products) {
      const item=await env.DB.prepare("SELECT product,instruction FROM current_inventory WHERE product=? AND orderId IS NULL AND batchOrderId IS NULL ORDER BY costCents IS NULL,costCents,createdAt,id LIMIT 1").bind(product).first<{product:string;instruction:string|null}>();
      if (!item) continue;
      if (["gpt:G75777360","gpt:G24324524","gpt:G19335525"].includes(item.product) && !item.instruction?.trim()) throw new HttpError(409,"备选货源的库存缺少专属教程，请先核查后再发货。");
      const goodsNo=inventoryGoodsNo(item.product);
      return json({inventory:true,goodsNo,supplierName:supplierNames[goodsNo] || "已导入库存"},200,{"Cache-Control":"no-store"});
    }
    const plan=order.product === "muse" ? (order.supplierPlan === "museWarranty" ? MUSE_ACCOUNT_SUPPLIER : MUSE_BASIC_SUPPLIER) : GPT_SUPPLIER_PRODUCTS[order.supplierPlan as keyof typeof GPT_SUPPLIER_PRODUCTS]; if (!plan) throw new HttpError(400,"商品货源尚未配置");
    if (order.supplierPlan === "mailCom") throw new HttpError(409,"Mail.com 库存不足，请先批量采购并导入库存；未执行采购。");
    return json(await chooseSupplier(env,order,plan.goodsNo),200,{"Cache-Control":"no-store"});
  }
  if (path === "/api/admin/supplier-deliver" && request.method === "POST") {
    const input = await body(request), id = str(input.id, 64);
    const order = await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(id).first<Row>();
    if (order?.supplierPlan === muse310.id) throw new HttpError(409, "绝版号请核款后在 16688 手动采购，再使用手动发货。");
    if (order && ((order.supplierPlan==="museWarranty" && (order.supplierProvider!=="leadxus" || !upstreamOn("museWarranty",(await supplyMap(env)).get("museWarranty")))) || order.supplierPlan === museOld.id || input.stockOnly===true || String(input.expectedGoodsNo).startsWith("owner:"))) {
      const product=ownerStockKey(order);
      const recipient=order.product==="muse-token"?order.contactEmail:order.target;
      if (!product || !order.paidAt || order.status!=="processing" || input.directPurchase===true ||
          !recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) throw new HttpError(409,"请核实收款和收件邮箱");
      if (!hasEmailConfig(env) || !await hasBuyerDelivery(env)) throw new HttpError(503,"买家邮件服务尚未启用");
      const task=await readSupplierTask(env,id);
      if (task) {
        const held=await env.DB.prepare("SELECT id FROM inventory_cards WHERE batchOrderId=? AND product IN (?,?)").bind(id,product,stockAlias(product)).first();
        if (!held) throw new HttpError(409,"已有其他交付记录，请先核查");
        return sendSupplierTask(env,order,recipient,task,ctx);
      }
      if (input.expectedInventory!==true || input.expectedGoodsNo!==product) throw new HttpError(409,"请先确认卡密库存");
      return sendSupplierTask(env,order,recipient,await reserveInventoryBatch(env,order,product),ctx);
    }
    if (!order || (!["gpt", "muse"].includes(order.product) && !isMuseToken300(order))) throw new HttpError(404, "未找到可采购的订单");
    if (!order.paidAt || order.status !== "processing") throw new HttpError(409, "请先核实收款，且订单须为待交付状态");
    if (order.supplierPlan === geminiPro.id) {
      if (order.paidAt === null || input.directPurchase === true) throw new HttpError(409, "请核实收款后从工作台确认发货方式");
      if (!hasEmailConfig(env) || !await hasBuyerDelivery(env)) throw new HttpError(503, "买家邮件服务尚未启用");
      let task = await readSupplierTask(env, id);
      if (order.supplierProvider === "leadxus" && (task?.state === "awaiting" || (!task && input.expectedInventory !== true))) {
        task = await fulfillLeadxus(env, order, input);
      }
      if (!task) {
        if (input.expectedInventory !== true || input.expectedGoodsNo !== geminiPro.id) throw new HttpError(409, "请先确认本单库存和发货数量");
        task = await reserveInventoryBatch(env, order);
      }
      return sendSupplierTask(env, order, order.target, task,ctx);
    }
    if (!hasEmailConfig(env) || !await hasBuyerDelivery(env)) throw new HttpError(503, "买家邮件服务尚未启用");
    const recipient = isMuseToken300(order) ? order.contactEmail : order.target;
    if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) throw new HttpError(409,"请先补充买家收件邮箱，未执行采购");
    // Existing 16688 purchases keep their original trade number and redemption
    // instructions. Unpurchased orders (including those predating the switch) use the new source.
    const topup = isMuseToken300(order);
    if ((topup || order.supplierProvider === "leadxus") && !order.paidAt) throw new HttpError(409, "请先核实收款。");
    const previous = topup ? await readSupplierTask(env, id) : null;
    if (previous?.state === "ready") return sendSupplierTask(env, order, recipient, previous,ctx);
    const legacy = previous?.state === "awaiting" && previous.tradeNo &&
      ["source:G55108222", "source:" + legacyToken300.goodsNo].includes(previous.instruction || "");
    if (!legacy && (topup || order.supplierProvider === "leadxus")) {
      return sendSupplierTask(env, order, recipient, await fulfillLeadxus(env, order, input),ctx);
    }
    const plan = legacy ? legacyToken300 : order.product === "muse" ? (order.supplierPlan === "museWarranty" ? MUSE_ACCOUNT_SUPPLIER : MUSE_BASIC_SUPPLIER) : GPT_SUPPLIER_PRODUCTS[order.supplierPlan as keyof typeof GPT_SUPPLIER_PRODUCTS];
    if (!plan) throw new HttpError(400, "商品货源尚未配置");
    if (!env.SUPPLIER_APP_ID || !env.SUPPLIER_SECRET) throw new HttpError(503, "16688 接口凭证尚未配置");
    const creds = { appId: env.SUPPLIER_APP_ID, secret: env.SUPPLIER_SECRET };
  type SupplierResult = { code: number; msg?: string; data?: Record<string, unknown> };
    let task = previous ?? await readSupplierTask(env, id);
    if (!task && order.supplierPlan === "mailCom" && order.quantity > 1) {
      if (input.expectedInventory !== true || input.expectedGoodsNo !== "G24433963") throw new HttpError(409, "请先确认本单库存和发货数量。");
      task = await reserveInventoryBatch(env, order);
    }
    if (!task) {
      let products=input.directPurchase === true || order.quantity > 1 ? [] : await fulfillmentInventoryProducts(env,order);
      if (input.directPurchase === true && !task) {
        if (typeof input.expectedGoodsNo !== "string" || typeof input.expectedCents !== "number") throw new HttpError(409,"请先确认采购货源和价格；未执行采购。");
        products=[];
      } else if (input.expectedInventory === true && typeof input.expectedGoodsNo === "string") {
        let firstAvailable = "";
        for (const product of products) {
          if (await env.DB.prepare("SELECT id FROM current_inventory WHERE product=? AND orderId IS NULL AND batchOrderId IS NULL LIMIT 1").bind(product).first()) { firstAvailable=product; break; }
        }
        if (!firstAvailable || inventoryGoodsNo(firstAvailable) !== input.expectedGoodsNo) throw new HttpError(409,"库存或成本排序已变化，请重新确认；未执行采购。");
        products=[firstAvailable];
      } else if (input.expectedGoodsNo !== undefined && input.expectedInventory !== true) {
        for (const product of products) if (await env.DB.prepare("SELECT id FROM current_inventory WHERE product=? AND orderId IS NULL AND batchOrderId IS NULL LIMIT 1").bind(product).first()) throw new HttpError(409,"商品库存已变化，请重新确认发货方式；未执行采购。");
        products=[];
      }
      for (const product of products) {
        if (["gpt:G75777360","gpt:G24324524","gpt:G19335525"].includes(product)) {
          const candidate=await env.DB.prepare("SELECT instruction FROM current_inventory WHERE product=? AND orderId IS NULL AND batchOrderId IS NULL ORDER BY costCents IS NULL,costCents,createdAt,id LIMIT 1").bind(product).first<{instruction:string|null}>();
          if (candidate && !candidate.instruction?.trim()) throw new HttpError(409,"备选货源的库存缺少专属教程，请先核查后再发货。");
        }
        await env.DB.batch([
        env.DB.prepare("INSERT OR IGNORE INTO supplier_fulfillment(orderId,state,tradeNo,card,instruction,inventoryId,updatedAt) SELECT ?,'ready',tradeNo,card,CASE product WHEN 'muse-basic-43844575' THEN ? WHEN 'muse-basic-66668406' THEN ? WHEN 'gpt:G95786160' THEN ? WHEN 'gpt:G88655555' THEN ? WHEN 'gpt:G63757710' THEN ? ELSE instruction END,id,? FROM current_inventory WHERE product=? AND orderId IS NULL AND batchOrderId IS NULL AND (product NOT IN ('gpt:G75777360','gpt:G24324524','gpt:G19335525') OR LENGTH(TRIM(COALESCE(instruction,'')))>0) AND NOT EXISTS (SELECT 1 FROM delivery_emails WHERE orderId=?) AND EXISTS (SELECT 1 FROM orders WHERE id=? AND status='processing' AND paidAt IS NOT NULL) ORDER BY costCents IS NULL,costCents,createdAt,id LIMIT 1").bind(id, muse438Guide, muse666Guide, newQualificationGuide, qualificationGuide, supplier637Guide, Date.now(), product, id, id),
        env.DB.prepare("UPDATE inventory_cards SET orderId=? WHERE id=(SELECT inventoryId FROM supplier_fulfillment WHERE orderId=?) AND orderId IS NULL AND batchOrderId IS NULL").bind(id, id),
        env.DB.prepare("INSERT OR IGNORE INTO order_procurement_cost(orderId,goodsNo,supplierName,costCents,source,updatedAt) SELECT ?,substr(product,5),'AI贝贝',costCents,'supplier',? FROM inventory_cards WHERE id=(SELECT inventoryId FROM supplier_fulfillment WHERE orderId=?) AND product='gpt:G88230690'").bind(id,Date.now(),id),
        env.DB.prepare("INSERT OR IGNORE INTO order_procurement_cost(orderId,goodsNo,supplierName,costCents,source,updatedAt) SELECT ?,substr(product,5),CASE product WHEN 'gpt:G95786160' THEN 'huaiyesu' WHEN 'gpt:G88655555' THEN 'lzz_ai小铺' WHEN 'gpt:G63757710' THEN '售后渠道 A' ELSE '原货源商（名称待核实）' END,costCents,'supplier',? FROM inventory_cards WHERE id=(SELECT inventoryId FROM supplier_fulfillment WHERE orderId=?) AND product IN ('gpt:G95786160','gpt:G88655555','gpt:G75777360','gpt:G63757710')").bind(id,Date.now(),id),
        env.DB.prepare("INSERT OR IGNORE INTO order_procurement_cost(orderId,goodsNo,supplierName,costCents,source,updatedAt) SELECT ?,?,?,costCents,'inventory',? FROM inventory_cards WHERE id=(SELECT inventoryId FROM supplier_fulfillment WHERE orderId=?) AND costCents IS NOT NULL AND ?<>''"+replaceProvisional).bind(id,inventoryGoodsNo(product),supplierNames[inventoryGoodsNo(product)] || "已导入库存",Date.now(),id,inventoryGoodsNo(product)),
      ]);
      task = await readSupplierTask(env, id);
      if (task) break;
      }
    }
    if (!task) {
      if (order.supplierPlan === "mailCom") throw new HttpError(409,"Mail.com 库存不足，请先批量采购并导入库存；未执行采购。");
      if (input.expectedInventory === true) throw new HttpError(409,"库存已变化，请重新确认后再发货；未执行采购。");
      let selected: Awaited<ReturnType<typeof chooseSupplier>>;
      try { selected=await chooseSupplier(env,order,plan.goodsNo); }
      catch(error) { if (error instanceof HttpError && error.message.includes("均缺货")) await env.DB.prepare("UPDATE orders SET stockIssue=1,updatedAt=? WHERE id=? AND status='processing'").bind(Date.now(),id).run(); throw error; }
      if (typeof input.expectedGoodsNo !== "string" || !Number.isSafeInteger(input.expectedCents)) throw new HttpError(409, "请先确认采购货源、数量和报价，未执行采购。");
      if (input.expectedGoodsNo !== selected.goodsNo || input.expectedCents !== Math.round(selected.total*100)) throw new HttpError(409,"货源或价格已变化，请重新询价确认，未执行采购。");
      await requireUpstream(env,supplyKey(order.supplierPlan,order.title));
      await reservePurchase(env, id, "CNY", input.expectedCents, selected.goodsNo, input.directPurchase === true);
      await env.DB.prepare("UPDATE orders SET stockIssue=0 WHERE id=?").bind(id).run();
      let purchase: SupplierResult;
      try { purchase = await supplierRequest(creds, "purchase", "create", { goods_no: selected.goodsNo, quantity: selected.quantity, remark: `订单码:${order.code} 平台订单:${order.id}` }) as SupplierResult; }
      catch { await env.DB.prepare("UPDATE supplier_fulfillment SET state='purchase_unknown',updatedAt=? WHERE orderId=?").bind(Date.now(), id).run(); throw new HttpError(502, "采购结果不明，请先在 16688 核查采购记录，勿重复采购"); }
      if (purchase.code !== 1 || !purchase.data || typeof purchase.data.trade_no !== "string") {
        await env.DB.prepare("UPDATE supplier_fulfillment SET state='purchase_unknown',updatedAt=? WHERE orderId=?").bind(Date.now(), id).run();
        throw new HttpError(502, "采购未确认，请先核查 16688 采购记录");
      }
      const actual = Number(purchase.data.total_amount);
      await env.DB.batch([
        env.DB.prepare("UPDATE supplier_fulfillment SET state='awaiting',tradeNo=?,batchCostCents=?,updatedAt=? WHERE orderId=?").bind(purchase.data.trade_no,selected.goodsNo === "G88230690" && Number.isFinite(actual) && actual > 0 ? Math.round(actual*100) : null,Date.now(),id),
        env.DB.prepare("INSERT OR IGNORE INTO order_procurement_cost(orderId,goodsNo,supplierName,costCents,source,updatedAt) VALUES(?,?,?,?, 'supplier',?)"+replaceProvisional).bind(id,selected.goodsNo,selected.supplierName,selected.goodsNo !== "G88230690" && Number.isFinite(actual) && actual > 0 ? Math.round(actual*100) : null,Date.now()),
      ]);
      task = { state: "awaiting", tradeNo: purchase.data.trade_no, card: null, instruction: `source:${selected.goodsNo}` };
    }
    if (task.state === "awaiting" && task.tradeNo) {
      let result: SupplierResult;
      try { result = await supplierRequest(creds, "purchase", "query", { trade_no: task.tradeNo }) as SupplierResult; }
      catch { throw new HttpError(502, "采购订单查询失败，请稍后重新点击发货，不会重复采购"); }
      if (result.code !== 1 || !result.data || ![4, 5].includes(Number(result.data.status))) throw new HttpError(409, "货源尚未发货，请稍后重新点击发货");
      const actualCost = Number(result.data.total_amount);
      if (task.instruction !== "source:G88230690" && Number.isFinite(actualCost) && actualCost > 0) await env.DB.prepare("UPDATE order_procurement_cost SET costCents=?,source='supplier',updatedAt=? WHERE orderId=? AND ((source='supplier' AND costCents IS NULL) OR source='provisional')").bind(Math.round(actualCost*100),Date.now(),id).run();
      const cards = Array.isArray(result.data.cards) ? result.data.cards : [];
      const credentials = cards.map(value => typeof value === "object" && value !== null && "code" in value && typeof value.code === "string" ? value.code.trim() : "").filter(Boolean);
      if (order.quantity > 1 && (credentials.length !== order.quantity || new Set(credentials).size !== credentials.length)) {
        throw new HttpError(409, "货源尚未返回完整的多份卡密，请核查采购单，勿重复采购。");
      }
      const card = credentials.join(order.quantity > 1 ? "\n\n" : "\n");
      if (!card) throw new HttpError(409, "货源未返回卡密，请核查采购订单");
      if (task.instruction === "source:G88230690") {
        const goods = typeof result.data.goods_no === "string" ? result.data.goods_no : "G88230690";
        if (goods !== "G88230690") throw new HttpError(409,"采购货源编号不一致，请核查采购单，勿重复采购。");
        const entries = cards.map(value => typeof value === "object" && value !== null && "code" in value ? String(value.code).trim() : "").filter(Boolean);
        if (entries.length !== 3 || new Set(entries).size !== 3) throw new HttpError(409,"备选采购未返回三份不同卡密，请核查采购单，勿重复采购。");
        const raw = typeof result.data.instruction === "string" ? result.data.instruction.trim() : "";
        const guide = [gmailBackupGuide, raw].filter(Boolean).join("\n\n");
        const recordedBatch = await env.DB.prepare("SELECT batchCostCents FROM supplier_fulfillment WHERE orderId=?").bind(id).first<{batchCostCents:number|null}>();
        const cents = Number.isFinite(actualCost) && actualCost > 0 ? Math.round(actualCost * 100) : recordedBatch?.batchCostCents ?? null;
        const cardRows = await Promise.all(entries.map(async (value, i) => ({id: crypto.randomUUID(), value, hash: await hash(value), cost: cents === null ? null : Math.floor(cents / 3) + (i < cents % 3 ? 1 : 0)})));
        const prior = await Promise.all(cardRows.map(row => env.DB.prepare("SELECT tradeNo FROM inventory_cards WHERE cardHash=?").bind(row.hash).first<{tradeNo:string}>()));
        if (prior.some(row => row && row.tradeNo !== task!.tradeNo)) throw new HttpError(409,"采购卡密与已有库存重复，请核查采购单，勿发货。");
        const now=Date.now();
        await env.DB.batch([
          ...cardRows.map(row => env.DB.prepare("INSERT OR IGNORE INTO inventory_cards(id,product,card,cardHash,tradeNo,instruction,costCents,createdAt) VALUES(?,'gpt:G88230690',?,?,?,?,?,?)").bind(row.id,row.value,row.hash,task!.tradeNo,guide,row.cost,now)),
          env.DB.prepare("UPDATE supplier_fulfillment SET state='ready', inventoryId=(SELECT id FROM inventory_cards WHERE product='gpt:G88230690' AND tradeNo=? AND orderId IS NULL AND batchOrderId IS NULL ORDER BY id LIMIT 1), updatedAt=? WHERE orderId=? AND state='awaiting' AND (SELECT COUNT(*) FROM inventory_cards WHERE product='gpt:G88230690' AND tradeNo=? AND orderId IS NULL AND batchOrderId IS NULL)=3").bind(task.tradeNo,now,id,task.tradeNo),
          env.DB.prepare("UPDATE inventory_cards SET orderId=? WHERE id=(SELECT inventoryId FROM supplier_fulfillment WHERE orderId=? AND state='ready') AND orderId IS NULL AND batchOrderId IS NULL").bind(id,id),
          env.DB.prepare("UPDATE supplier_fulfillment SET card=(SELECT card FROM inventory_cards WHERE id=inventoryId AND orderId=?),instruction=(SELECT instruction FROM inventory_cards WHERE id=inventoryId AND orderId=?) WHERE orderId=? AND state='ready'").bind(id,id,id),
          env.DB.prepare("UPDATE order_procurement_cost SET costCents=(SELECT costCents FROM inventory_cards WHERE id=(SELECT inventoryId FROM supplier_fulfillment WHERE orderId=?)),updatedAt=? WHERE orderId=? AND source='supplier' AND costCents IS NULL").bind(id,now,id),
        ]);
        task=await env.DB.prepare("SELECT state,tradeNo,card,instruction FROM supplier_fulfillment WHERE orderId=?").bind(id).first<{state:string;tradeNo:string|null;card:string|null;instruction:string|null}>();
        if (!task || task.state !== "ready" || !task.card) throw new HttpError(409,"批量库存正在处理或需要核查，请刷新订单，勿重复采购。");
      } else {
      const fallback = order.product === "muse" ? "请使用美国 IP 登录 Muse，通过验证码获取地址查看验证码；账号自带 10 亿 Token。请检查首次登录并换绑自己的邮箱。" : order.supplierPlan === "plus15Day" ? "请输入账号及密码登录，将 2FA 密钥输入 https://2fa.fun/ 或 https://2fa.live/ 获取验证码。供货商提供 15 天质保，请勿换绑、修改密码或 2FA，否则不再提供质保。" : order.supplierPlan === "plusAccount" ? "请在购买后 20 分钟内完成兑换并检查首次登录。验证码获取地址：https://2fa.vip/。售后规则请联系货源商确认。" : order.supplierPlan === "halfPriceAccount" || order.supplierPlan === "halfPriceAccountOneMonth" ? `账号资料格式：账号、密码和 2FA。验证码获取地址：https://2fa.run/（备用：https://2fa.fun/）。该账号包含${order.supplierPlan === "halfPriceAccount" ? "两个月" : "一个月"}半价资格，不包含 Plus 订阅。` : "请访问 https://shuwang.space/ ，使用收到的卡密按网站说明自行充值；发货并不代表充值已经完成。";
      const recordedSource=task.instruction?.match(/^source:(G\d+)$/)?.[1] || "";
      const queriedSource=typeof result.data.goods_no === "string" ? result.data.goods_no : "";
      if (recordedSource && queriedSource && recordedSource !== queriedSource) throw new HttpError(409,"货源编号与采购记录不一致，请核查后再发货。");
      const goodsNo=queriedSource || recordedSource;
      if (["halfPriceAccountOneMonth","halfPriceTopup","philippinesTopup","vietnamPlus30"].includes(order.supplierPlan || "") && !goodsNo) throw new HttpError(409,"无法确认这笔采购的货源编号，请核查后再发货。");
      const rawInstruction=typeof result.data.instruction === "string" ? result.data.instruction.trim() : "";
      const apiMailGuide = goodsNo === "G27467630" ? muse274Guide : "";

      if (["G55108222","G17614190","G24324524","G53967132","G19335525","G75777360"].includes(goodsNo) && !rawInstruction) throw new HttpError(409,"货源未返回专属教程，已采购，请核查教程后再发货，勿重复采购。");
      const instruction = goodsNo === legacyToken300.goodsNo ? legacyToken300Guide : goodsNo === "G27467630" ? apiMailGuide : goodsNo === "G55108222" ? ["兑换网址：https://muse.dasaobi.top/\n使用收到的卡密，按兑换页面指引完成兑换。如有问题请联系客服。", rawInstruction].join("\n\n") : goodsNo === "G43844575" ? muse438Guide : goodsNo === "G66668406" ? muse666Guide : goodsNo === "G88230690" ? [gmailBackupGuide,rawInstruction].filter(Boolean).join("\n\n") : goodsNo === "G30430004" ? [gmailAccountGuide,rawInstruction].filter(Boolean).join("\n\n") : goodsNo === "G82369242" ? vietnamPlusGuide : goodsNo === "G94215456" ? [plus15NewGuide,rawInstruction].filter(Boolean).join("\n\n") : goodsNo === "G39595340" ? [plusAccountGuide,rawInstruction].filter(Boolean).join("\n\n") : goodsNo === "G42078548" ? freeAccountGuide : goodsNo === "G95786160" ? newQualificationGuide : goodsNo === "G63757710" ? supplier637Guide : goodsNo === "G88655555" ? qualificationGuide : goodsNo === "G17614190" ? [halfPriceTopupGuide,rawInstruction].filter(Boolean).join("\n\n") : goodsNo === "G24324524" ? [visaTopupGuide,rawInstruction].filter(Boolean).join("\n\n") : goodsNo === "G53967132" ? [philippinesSupplierGuide,rawInstruction].filter(Boolean).join("\n\n") : rawInstruction || fallback;
      const saved = await env.DB.prepare("UPDATE supplier_fulfillment SET state='ready',card=?,instruction=?,updatedAt=? WHERE orderId=? AND state='awaiting'").bind(card, instruction, Date.now(), id).run();
      if (!saved.meta.changes) throw new HttpError(409, "订单正在处理，请刷新");
      task = { ...task, state: "ready", card, instruction };
      }
    }
    return sendSupplierTask(env, order, recipient, task,ctx);
  }
  if (path === "/api/admin/send-delivery" && request.method === "POST") {
    return sendManualDelivery(env, await body(request),ctx,owner);
  }
  if (path === "/api/admin/prepare-mail-retry" && request.method === "POST") {
    if (!owner) throw new HttpError(403,"仅店主可恢复手动发货");
    const input=await body(request);
    const order=await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(str(input.id,64)).first<Row>();
    if (!order || !order.paidAt || order.status!=="processing" || isToken30(order)) throw new HttpError(409,"订单状态已变化，请刷新");
    const original=order.product==="muse-token" ? order.contactEmail : order.target;
    const recipient=str(input.recipient,254);
    if (!original || input.confirmNotSent!==true || !validDeliveryAddress(recipient)
      || (validDeliveryAddress(original) && original!==recipient)) throw new HttpError(400,"请确认未发出并核对收件邮箱");
    if (!await resolveManualAttempt(env,order,str(input.attempt,64),{recipient}))
      throw new HttpError(409,"发货状态已变化，请刷新核对");
    return json({ok:true});
  }
  if (path === "/api/admin/reconcile-delivery" && request.method === "POST") {
    if (!owner) throw new HttpError(403, "仅店主可核查发货记录");
    const id = str((await body(request)).id, 64);
    const order = await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(id).first<Row>();
    if (!order) throw new HttpError(404, "未找到订单");
    if (await reconcileUnknownDelivery(env, order)) return json({ ok: true, reconciled: true });
    return json({ ok: true, reconciled: false, message: "发件箱中暂未找到匹配邮件，请稍后再核查" });
  }
  if (path === "/api/admin/confirm-external-delivery" && request.method === "POST") {
    const input = await body(request), id = str(input.id, 64), note = str(input.note, 500);
    if (input.checked !== true || note.length < 6) throw new HttpError(400, "请确认客户已收到交付内容，并填写至少 6 字的核查备注");
    const now = Date.now();
    // Share the same order-level lock as manual mail and supplier purchasing.
    const result = await env.DB.batch([
      env.DB.prepare("INSERT OR IGNORE INTO delivery_emails(orderId,status,createdAt) SELECT id,'external',? FROM orders WHERE id=? AND (product IN ('gpt','muse') OR (product='muse-token' AND title='Muse Token · 300亿 Token' AND contactEmail IS NOT NULL)) AND status='processing' AND paidAt IS NOT NULL AND NOT EXISTS (SELECT 1 FROM supplier_fulfillment WHERE orderId=orders.id) AND NOT EXISTS (SELECT 1 FROM delivery_history WHERE orderId=orders.id AND state IN ('sending','unknown'))").bind(now, id),
      env.DB.prepare("UPDATE orders SET status='complete',completedAt=?,delivery=?,stockIssue=0,updatedAt=? WHERE id=? AND status='processing' AND changes()=1").bind(now, JSON.stringify({ method: "manual", confirmedAt: now }), now, id),
      env.DB.prepare("INSERT INTO audit(orderId,action,createdAt) SELECT ?,'external_delivery_confirmed',? WHERE changes()=1").bind(id, now),
      env.DB.prepare("INSERT INTO delivery_history(id,orderId,text,state,createdAt) SELECT ?,?,?,'confirmed',? WHERE changes()=1").bind(crypto.randomUUID(), id, `店主确认已通过邮件交付。核查备注：${note}`, now),
      env.DB.prepare("UPDATE plus_stock SET usedAt=? WHERE orderId=? AND usedAt IS NULL AND changes()=1").bind(now,id),
    ]);
    if (!result[1].meta.changes) throw new HttpError(409, "订单须已核实收款且待交付；已有采购或发货记录时请先核查，不能重复确认");
    const completed = await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(id).first<Row>();
    if (completed && completed.product !== "partner" && completed.amountCents > 10000) await finishStandardPartnerBonus(env,completed,ctx);
    return json({ ok: true });
  }
  if (path === "/api/admin/vibe-pay/check" && request.method === "POST") {
    const input = await body(request);
    const productsMap = paidProducts(env);
    if (!vibePayConfigured(env)) {
      return json({
        ok: true,
        configured: false,
        enabled: false,
        products: Object.fromEntries(Object.entries(productsMap).map(([productKey, outProductId]) => [productKey, { enabled: false, outProductId, productKey }])),
        message: "尚未配置支付宝 Vibe Pay 凭证（VIBE_PAY_APP_ID / VIBE_PAY_PRIVATE_KEY / VIBE_PAY_ALIPAY_PUBLIC_KEY）",
      });
    }
    const orderId = str(input.orderId, 64);
    if (orderId) {
      const row = await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(orderId).first<Row>();
      if (!row) throw new HttpError(404, "订单不存在");
      const synced = await syncVibePayOrder(env, row, undefined, true,ctx);
      return json({
        ok: true,
        configured: true,
        orderId: synced.row.id,
        status: synced.row.status,
        paidAt: synced.row.paidAt,
        confirmed: synced.confirmed,
        checked: synced.checked,
        error: synced.error ?? null,
      });
    }
    const requestedKey = str(input.productKey, 64);
    const entries = requestedKey && Object.hasOwn(productsMap, requestedKey)
      ? [[requestedKey, productsMap[requestedKey]] as const]
      : Object.entries(productsMap);
    const results = await Promise.all(entries.map(async ([productKey, outProductId]) => {
      const effectiveUnitPriceCents = await effectiveVibePayUnitPriceCents(env, productKey);
      try {
        const charge = await queryVibePayCharge(env, outProductId);
        const enabled = effectiveUnitPriceCents !== null && isVibePayChargeReadyForAmount(charge, effectiveUnitPriceCents);
        return [productKey, { ok: true, productKey, outProductId, effectiveUnitPriceCents, enabled, charge }] as const;
      } catch (error) {
        const message = error instanceof VibePayError ? `${error.code}: ${error.message}` : "Vibe Pay 商品查询失败";
        return [productKey, { ok: false, productKey, outProductId, effectiveUnitPriceCents, enabled: false, message }] as const;
      }
    }));
    const products = Object.fromEntries(results);
    const anyEnabled = results.some(([, item]) => item.enabled);
    return json({ ok: true, configured: true, enabled: anyEnabled, products });
  }
  if (path === "/api/admin/update" && request.method === "POST") {
    const input = await body(request);
    if (input.action === "cancel_confirmation") {
      if (!owner) throw new HttpError(403, "仅店主可撤销核款");
      return cancelConfirmation(env, input);
    }
    return updateAdminOrder(env, input,ctx);
  }
  throw new HttpError(404, "接口不存在");
}
const worker = {
  async fetch(request: Request, env: Env, ctx: ExecutionContextLike, render: {skin?: SkinSetting | null}): Promise<Response> {
    const acceptedAt = Date.now();
    const url = new URL(request.url), path = url.pathname.replace(/\/$/, "");
    if (["musetoken.store","api.musetoken.store"].includes(url.hostname) && url.protocol === "http:") {
      url.protocol = "https:";
      return Response.redirect(url.toString(), 308);
    }
    const syncTelegram = () => ctx.waitUntil(syncTelegramOrders(env, acceptedAt).catch(() => console.error("telegram_order_sync_failed")));
    const origin = request.headers.get("Origin");
    const githubPagesOrigin = "https://daolingz46-tech.github.io";
    const corsOrigin = origin === url.origin || (origin === githubPagesOrigin && !path.startsWith("/api/admin/")) ? origin : "";
    const withCors = (response: Response) => {
      const headers = new Headers(response.headers);
      headers.set("X-Robots-Tag", "noindex, nofollow, nosnippet");
      if (!corsOrigin) return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
      headers.set("Access-Control-Allow-Origin", corsOrigin);
      headers.set("Access-Control-Allow-Credentials", "true");
      headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      headers.set("Access-Control-Allow-Headers", "Content-Type");
      headers.set("Access-Control-Max-Age", "86400");
      headers.append("Vary", "Origin");
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    };
    try {
      if (request.method === "POST") {
        const group = ["/api/admin/login","/api/admin/login-code","/api/admin/mini-login","/api/admin/telegram-login","/api/agent/login","/api/agent/login-code","/api/agent/phone-login","/api/agent/phone-code"].includes(path)
          ? "login" : path === "/api/orders/find" ? "lookup" : path === "/api/orders/email" ? "email" : "";
        const limiter = group === "email" ? env.EMAIL_LIMIT : env.ACCESS_LIMIT;
        const ip = request.headers.get("CF-Connecting-IP");
        if (group && ip && limiter) {
          // Keep the existing per-action D1 limits even if the edge binding is unavailable.
          const result = await limiter.limit({key:group+":"+ip}).catch(()=>null);
          if (result && !result.success) return withCors(json({message:"操作频繁，请稍后再试"},429,{"Retry-After":"60","Cache-Control":"no-store"}));
        }
      }
      if (path === "/api/admin/telegram-entry" && request.method === "GET" && url.hostname === "musetoken.store") return telegramAdminEntry((await readSkin(env).catch(() => null))?.skin);
      if (path === "/api/admin/telegram-login" && request.method === "POST" && url.hostname === "musetoken.store") return await telegramAdminLogin(env, request);
      if (path === "/api/telegram/orders" && request.method === "POST") {
        const response = await telegramOrderWebhook(env, request, async input => {
          try {
            await sendManualDelivery(env, input);
            return "邮件已发送，订单已标记为已交付。";
          } catch (error) {
            return error instanceof HttpError ? error.message : "发送未确认，请在工作台核查发件箱和发货记录。";
          }
        }, (chatId, destination) => createTelegramAdminLink(env.DB, chatId, destination), async (id, action) => {
          try {
            const result = await updateAdminOrder(env, { id, action, checked: true }, ctx, action === "confirm" ? "reported" : "processing");
            const data = await result.json() as {message?:string};
            if (data.message) return data.message;
            return action === "confirm" ? "已核实收款，可以继续交付。" : "已确认充值到账。";
          } catch (error) {
            return error instanceof HttpError ? error.message : "操作结果待确认，请重新查看订单。";
          }
        });
        if (response.status === 200) syncTelegram();
        return response;
      }
      if (!path.startsWith("/api/")) {
        const legacyGeminiPath = path === "/gemini-antigravity";
        if (legacyGeminiPath || url.hostname === "api.musetoken.store" || url.hostname.endsWith(".workers.dev")) {
          if (legacyGeminiPath) url.pathname = "/gemini/";
          url.hostname = "musetoken.store"; url.protocol = "https:"; url.port = "";
          return Response.redirect(url.toString(), 308);
        }
        const documentRequest = request.method === "GET" && (!path.includes(".") || path.endsWith(".html"));
        const source = documentRequest ? new Request(request) : request;
        if (documentRequest) {
          source.headers.delete("If-None-Match");
          source.headers.delete("If-Modified-Since");
        }
        const skin = documentRequest ? documentSkin(env) : null;
        let asset = await env.ASSETS.fetch(source);
        if (asset.status === 404 && request.method === "GET" && (documentRequest || request.headers.get("Accept")?.includes("text/html"))) {
          const missing = await env.ASSETS.fetch(new Request(new URL("/404/", url)));
          if (missing.ok && missing.headers.get("Content-Type")?.startsWith("text/html")) {
            asset = new Response(missing.body, {status:404, headers:missing.headers});
          }
        }
        const headers = new Headers(asset.headers);
        const sensitiveQuery = [...url.searchParams.keys()].some(key => /^(o|tb|order|orderId|token|receipt|receipts|payment|session|code|email|activate|auth|access|ticket|ref|referral|referralCode|phone|invite|requestId)$/i.test(key));
        if ((!publicPaths.has(path) && !path.startsWith("/_next/")) || sensitiveQuery || asset.status >= 400) {
          headers.set("X-Robots-Tag", "noindex, nofollow, nosnippet");
        }
        if (/^\/(admin|agent)(\/|$)/.test(path) || sensitiveQuery) headers.set("Cache-Control", "private, no-store");
        if (request.method === "GET" && asset.body && headers.get("Content-Type")?.startsWith("text/html")) {
          render.skin = await (skin ?? documentSkin(env));
        } else if (!sensitiveQuery && asset.status === 200 && !headers.has("Set-Cookie") &&
          /^\/_next\/static\/(?:chunks\/(?:turbopack-)?[a-z0-9_-]{12,}\.(?:js|css)|media\/[\w.-]+\.[a-z0-9_-]{12,}\.(?:woff2|ico|webp|avif|png|svg))$/i.test(path)) {
          headers.set("Cache-Control", "public, max-age=31536000, immutable");
        }
        return new Response(asset.body, { status: asset.status, statusText: asset.statusText, headers });
      }
      if (request.method === "OPTIONS") {
        if (!corsOrigin) throw new HttpError(403, "请求来源无效，请刷新页面");
        return withCors(new Response(null, { status: 204 }));
      }
      const nativeAdmin = !origin && path.startsWith("/api/admin/") && (path === "/api/admin/mini-login" || path === "/api/admin/login-code" || /^Bearer [a-f0-9]{64}$/.test(request.headers.get("Authorization") || ""));
      const nativeStore = !origin && request.method === "POST" && ["/api/orders", "/api/orders/lookup", "/api/orders/report", "/api/orders/find"].includes(path);
      if (request.method !== "GET" && !corsOrigin && !nativeAdmin && !nativeStore) throw new HttpError(403, "请求来源无效，请刷新页面");
      if (request.method === "GET" && origin && !corsOrigin) throw new HttpError(403, "请求来源无效，请刷新页面");
      if (path === "/api/health" && request.method === "GET") {
        await env.DB.prepare("SELECT id FROM orders LIMIT 1").all();
        return withCors(json({ ok: true, service: "muse-store", checkedAt: Date.now() }));
      }
      if (path === "/api/skin" && request.method === "GET") return withCors(json(await readSkin(env)));
      if (path === "/api/navigation" && request.method === "GET") return withCors(json(await tabOrder(env),200,{"Cache-Control":"no-store"}));
      if (path === "/api/announcement" && request.method === "GET") {
        return withCors(json({ announcement: await readSiteAnnouncement(env.DB) }, 200, { "Cache-Control": "no-store" }));
      }
      if (path === "/api/vibe-pay/product" && request.method === "GET") {
        await limit(env, request, "vibe-pay-product", 60, 60);
        const productsMap = paidProducts(env);
        const plans = url.searchParams.get("memberships");
        const entries = await Promise.all(
          Object.entries(productsMap).filter(([key])=>url.searchParams.get("scope")==="store" ?
            !/^(?:partner-|api-)/.test(key) && !partnerUpgradePlans.some(plan=>plan.id===key) :
            plans==="api" ? key.startsWith("api-") :
            plans!=="1" || partnerMemberships.some(plan=>plan.id===key)).map(async ([productKey, outProductId]) =>
            [productKey, await queryVibePayProductEntry(env, productKey, outProductId, 10000)] as const),
        );
        const products = Object.fromEntries(entries);
        const primary = entries[0]?.[1] ?? {
          configured: vibePayConfigured(env),
          enabled: false,
          outProductId: "",
          productKey: "",
          billingMode: null,
          priceCents: null,
          effectiveUnitPriceCents: null,
        };
        return withCors(json({
          ...primary,
          enabled: entries.some(([, item]) => item.enabled),
          products,
        }, 200, { "Cache-Control": "no-store" }));
      }
      if (path === "/api/catalog/gemini" && request.method === "GET") {
        await limit(env,request,"gemini-offer",60,60);
        const now = Date.now();
        const [offer, supplierStock, override] = await Promise.all([
          getGeminiOffer(env.DB, now),
          saleHolds(env.DB).then(holds => holds[geminiPro.id] ? "out_of_stock" : getGeminiSupplierStock(env.LEADXUS_RESELLER_API_KEY, now)),
          checkoutPrice(env.DB,geminiPro.id),
        ]);
        return withCors(json({ ...offer, ...(override ? { unitPriceCents: override.priceCents, priceOverrideCents: override.priceCents } : {}), supplierStock }));
      }
      if (path === "/api/catalog/sales" && request.method === "GET") {
        const rows=await env.DB.prepare("SELECT product,supplierPlan,title,SUM(quantity) AS n FROM orders WHERE paidAt>=? AND status IN ('processing','complete') GROUP BY product,supplierPlan,title").bind(1793898022000).all<{product:string;supplierPlan:string|null;title:string;n:number}>();
        const counts:Record<string,number>={};
        for(const row of rows.results) {
          const key=row.product === "muse" ? `muse:${row.supplierPlan === museOld.id ? museOld.id : row.supplierPlan === muse310.id ? muse310.id : row.supplierPlan === "museWarranty" ? "warranty" : "basic"}` : row.product === "muse-token" ? tokenPlans.find(p=>row.title===`Muse Token · ${p.label}`)?.id : row.product === "gpt" && row.supplierPlan ? `gpt:${row.supplierPlan}` : undefined;
          const fullKey=row.product === "muse-token" && key ? `token:${key}` : key;
          if(fullKey)counts[fullKey]=(counts[fullKey] || 0)+row.n;
        }
        // Preserve the storefront's previous display total, adding confirmed paid orders and deterministic daily 10-100 growth.
        const paidOrders = await env.DB.prepare("SELECT COUNT(*) AS n FROM orders WHERE paidAt>=? AND status IN ('processing','complete')").bind(SALES_BASE_AT).first<number>("n");
        return withCors(json({counts,orderTotal:SALES_BASE_TOTAL+(paidOrders ?? 0)+salesAutoGrowth(Date.now())},200,{"Cache-Control":"no-store"}));
      }
      if (path === "/api/support-qr" && request.method==="GET") {
        const row=await env.DB.prepare("SELECT qrData FROM agent_support JOIN active_agent_links ON id=agentId WHERE qrKey=?")
          .bind(url.searchParams.get("key") || "").first<{qrData:string}>();
        if (!row) return new Response(null,{status:404});
        return new Response(Uint8Array.from(atob(row.qrData),c=>c.charCodeAt(0)),{headers:{
          "Content-Type":"image/jpeg","X-Content-Type-Options":"nosniff","Cache-Control":"no-store","Content-Security-Policy":"default-src 'none'; sandbox"
        }});
      }
      if (path === "/api/referral" && request.method === "GET") {
        const code = url.searchParams.get("code") || "";
        if (!/^[a-f0-9]{32}$/.test(code)) return withCors(json({ valid:false }));
        const agent = await env.DB.prepare("SELECT id FROM active_agent_links WHERE referralCode=?").bind(code).first();
        const support=agent ? await env.DB.prepare(`SELECT s.wechat,s.qq,s.qrKey FROM active_agent_links a
          JOIN agent_support s ON s.agentId=a.id OR s.agentId=a.payeeId
          WHERE a.referralCode=? ORDER BY s.agentId=a.id DESC LIMIT 1`).bind(code).first<Support>() : null;
        return withCors(json({ valid: Boolean(agent), support:support ?? undefined },200,{"Cache-Control":"no-store"}));
      }
      if (path === "/api/availability" && request.method === "GET") {
        await limit(env, request, "availability", 90, 60);
        const museOnly = url.searchParams.get("category") === "muse";
        const policies=await supplyMap(env);
        const enabled=(key:string)=>upstreamOn(key,policies.get(key));
        const supplierProducts = museOnly ? [] : activeGptProducts().filter(([key]) => !leadxusProduct(key) && enabled(key));
        const resellerKey = env.LEADXUS_RESELLER_API_KEY;
        const resellerEntries = leadxusConfigured(resellerKey) ? Promise.all(Object.entries({
          ...(enabled("museWarranty") ? {museAccount:"museWarranty"} : {}),
          ...(museOnly ? {} : { vietnamPlus30: "vietnamPlus30", gmailAccount: "gmailAccount", codexPhone: codexPhone.id }),
        }).filter(([,plan])=>enabled(plan)).map(async ([key, plan]) => {
          try { await leadxusQuote(resellerKey, (await activeProduct(env, plan))!.id); return [key, true] as const; }
          catch (error) { return [key, error instanceof LeadxusError && error.code === "PRODUCT_UNAVAILABLE" ? false : null] as const; }
        })) : Promise.resolve([]);
        const entries = env.SUPPLIER_APP_ID && env.SUPPLIER_SECRET ? await Promise.all(supplierProducts.map(async ([key,plan]) => {
          try { for (const goodsNo of [plan.goodsNo,...(SUPPLIER_BACKUPS[key] || [])]) { const result = await supplierRequest({ appId: env.SUPPLIER_APP_ID!, secret: env.SUPPLIER_SECRET! }, "purchase", "quotePrice", { goods_no: goodsNo, quantity: 1 }) as {code:number;msg?:string;message?:string;data?:{available_quantity?:number}}; const n = result.data?.available_quantity; if (result.code !== 1 || !result.data) { if (unavailableSupplierMessages.has(safeSupplierMessage(result.msg || result.message))) continue; return [key,null] as const; } if (typeof n !== "number") return [key,null] as const; if (n >= (goodsNo === "G88230690" ? 3 : 1)) return [key,true] as const; } return [key,false] as const; }
          catch { return [key, null] as const; }
        })) : [];
        const local=(await env.DB.prepare("SELECT DISTINCT product FROM current_inventory WHERE orderId IS NULL AND batchOrderId IS NULL").all<{product:string}>()).results;
        const stock:Record<string,boolean|null>=Object.fromEntries([...entries,...await resellerEntries]);
        for (const key of ["museWarranty","vietnamPlus30","gmailAccount",codexPhone.id,"philippinesTopup",geminiPro.id]) {
          const field=key==="museWarranty"?"museAccount":key;
          if (local.some(row=>catalogStockKeys(key).includes(row.product))) stock[field]=true;
          else if (!enabled(key)) stock[field]=false;
        }
        stock.museOld=true;
        for (const key of Object.keys(await saleHolds(env.DB,true))) stock[key==="museWarranty"?"museAccount":key]=false;
        return withCors(json({ stock }, 200, {"Cache-Control":"no-store"}));
      }
      if (path==="/api/admin/partner-events") {
        if (request.method!=="GET" || request.headers.get("Upgrade")?.toLowerCase()!=="websocket" ||
            !origin || origin!==url.origin || !await requireAdmin(env,request)) throw new HttpError(403,"仅店主可订阅");
        if (!env.PARTNER_EVENTS) throw new HttpError(503,"提醒服务暂不可用");
        return await connectOwner(env.PARTNER_EVENTS) as unknown as Response;
      }
      if (path.startsWith("/api/admin/")) return withCors(await admin({
        ...env,
        notifySecurity: () => ctx.waitUntil(sendSecurityPushes(env).catch(() => console.error("security_queue_failed"))),
      }, request, path, syncTelegram,ctx));
      if (path === "/api/catalog/custom" && request.method === "GET") {
        const [rows, holds, order, overrides, promotions, availability] = await Promise.all([
          env.DB.prepare("SELECT id,title,category,description,priceCents FROM custom_products WHERE active=1 ORDER BY createdAt DESC").all(),
          saleHolds(env.DB,true), displayOrder(env.DB), priceOverrideMap(env.DB), activePromotions(env.DB), giftAvailability(env.DB),
        ]);
        return withCors(json({items:rows.results, holds, promotions, displayOrder:order, prices:Object.fromEntries(overrides), ...availability}));
      }
      if (path.startsWith("/api/agent/")) return withCors(await markAgentCheckout(request,path,await agentApi(env,request,path,ctx),hash));
      if (path === "/api/traffic" && request.method === "POST") {
        await limit(env,request,"traffic",60,60);
        const input = await body(request);
        if (!await recordTraffic(env.DB,input)) throw new HttpError(400,"访问记录无效");
        return withCors(json(input.reportedSource === undefined ? {ok:true} : {ok:true,sourceRecorded:true}));
      }
      if (path === "/api/visit" && request.method === "POST") {
        await limit(env, request, "visit", 60, 60);
        const input = await body(request);
        const id = str(input.id, 64), page = input.page === "/" ? "/" : "";
        const source = ["direct", "wechat", "search", "social", "external"].includes(String(input.source)) ? String(input.source) : "external";
        const device = ["mobile", "tablet", "desktop"].includes(String(input.device)) ? String(input.device) : "desktop";
        if (!/^[a-f0-9-]{36}$/i.test(id) || !page) throw new HttpError(400, "访问记录无效");
        await env.DB.prepare("INSERT OR IGNORE INTO visits(id,page,source,device,createdAt) VALUES(?,?,?,?,?)").bind(id, page, source, device, Date.now()).run();
        return withCors(json({ ok: true }, 201));
      }
      if (/^\/api\/tutorial-images\/[a-f0-9-]{36}$/.test(path) && request.method === "GET") {
        const image = await env.DB.prepare("SELECT mime,data FROM tutorial_images WHERE id=?").bind(path.split("/").pop()).first<{ mime: string; data: string }>();
        if (!image) throw new HttpError(404, "图片不存在");
        const binary = atob(image.data), bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
        return withCors(new Response(bytes.buffer as ArrayBuffer, { headers: { "Content-Type": image.mime, "Cache-Control": "public,max-age=31536000,immutable", "X-Content-Type-Options": "nosniff" } }));
      }
      if (/^\/api\/delivery-files\/[a-f0-9-]{36}$/.test(path) && request.method === "GET") {
        const id = path.split("/").pop()!;
        const signature = url.searchParams.get("signature") || "";
        const expiry = signature.slice(0,12);
        if (!/^[a-f0-9]{64}$/.test(signature) || parseInt(expiry,16)<=Date.now() ||
            !same(signature, await fileSignature(env, id, expiry))) throw new HttpError(403, "附件链接无效");
        const file = await env.DB.prepare("SELECT * FROM delivery_files WHERE id=?").bind(id).first<DeliveryFile>();
        if (!file || file.uploadedBytes !== file.size) throw new HttpError(404, "附件不存在");
        const bytes = await fileBytes(env, id, file.size);
        return withCors(new Response(bytes.buffer as ArrayBuffer, { headers: { "Content-Type": file.mime, "Content-Length": String(file.size), "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`, "Cache-Control": "private,no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" } }));
      }
      if (/^\/api\/payment-qr\/(wechat|alipay)$/.test(path) && request.method === "GET") {
        const imageUrl = new URL(`/sites/muse/${path.split("/").pop()}-collection.png`, url);
        const response = await env.ASSETS.fetch(new Request(imageUrl));
        return withCors(new Response(response.body, { status: response.status, headers: { "Content-Type": "image/png", "Cache-Control": response.ok ? "private, max-age=60" : "no-store", "X-Content-Type-Options": "nosniff" } }));
      }
      if (request.method !== "POST") throw new HttpError(405, "请求方式无效");
      const input = await body(request);
      if (path === "/api/partner-reservations") {
        await limit(env,request,"partner-reserve",8,3600);
        const plan = partnerMemberships.find(p=>p.id===input.planId && p.id.startsWith("api-"));
        const applicant=str(input.applicant,60),channel=str(input.channel,12),intro=str(input.intro,120);
        if (!plan || !applicant || !intro || /[\r\n\0]/.test(applicant+intro) ||
            !["独立网站","移动应用","正在搭建"].includes(channel))
          throw new HttpError(400,"请核对预约档位、称呼和店铺信息。");
        const email=address(input.email);
        const prefix="预约 · "+plan.label+" · ";
        // One open request per email and tier. A reservation never creates an order or grants access.
        const reservation=await env.DB.prepare(`INSERT INTO partner_applications(id,kind,applicant,channel,intro,email,createdAt)
          SELECT ?,'api',?,?,?,?,? WHERE NOT EXISTS (
            SELECT 1 FROM partner_applications WHERE kind='api' AND status='pending' AND email=? AND instr(intro,?)=1
          )`).bind(crypto.randomUUID(),applicant,channel,prefix+intro,email,Date.now(),email,prefix).run();
        if(reservation.meta.changes) publishPartner(env,"reservation",ctx);
        return withCors(json({ok:true}));
      }
      if (path === "/api/partner-application")
        throw new HttpError(410,"请刷新合伙人页面，选择对应档位开通。");
      if (path === "/api/product-request") {
        await limit(env, request, "product-request", 5, 3600);
        const message = str(input.message, 1000), id = str(input.id, 64);
        if (!message || !/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(400, "请填写想要的商品");
        if (!hasEmailConfig(env)) throw new HttpError(503, "暂时无法发送，请稍后再试");
        try { await sendEmail(env, `request:${id}`, "客户想要的商品", `<p style="white-space:pre-wrap">${escapeHtml(message)}</p>`, message); }
        catch { throw new HttpError(502, "暂时无法发送，请稍后再试"); }
        return withCors(json({ ok: true }));
      }
      if (path === "/api/orders") {
        const response = await createOrder(env, request, input, ctx);
        if (response.status === 201) syncTelegram();
        return withCors(response);
      }
      if (path === "/api/orders/email") return withCors(await emailHistory(env,request,input,ctx));
      if (path === "/api/orders/find") {
        const identifier = str(input.identifier, 64);
        if (!/^\d{4}$/.test(identifier) && !/^M[a-f0-9]{32}$/i.test(identifier)) throw new HttpError(400, "请输入 4 位订单码或完整订单编号");
        if (/^\d{4}$/.test(identifier)) throw new HttpError(403,"跨设备查询请在上方验证下单邮箱，或粘贴完整的订单链接。");
        await limit(env, request, "order-id", 60, 3600);
        const row = await env.DB.prepare("SELECT code,title,amountCents,status,expiresAt FROM orders WHERE id=?")
          .bind(`M${identifier.slice(1).toLowerCase()}`).first<Row>();
        if (!row) throw new HttpError(404, "未找到订单，请检查输入");
        const status = row.status === "pending" && row.expiresAt <= Date.now() ? "expired" : row.status;
        return withCors(json({ kind: "summary", code: row.code, title: row.title, amountCents: row.amountCents, status }));
      }
      if (path === "/api/orders/lookup" || path === "/api/orders/report") {
        await limit(env, request, "lookup", 180, 60);
        const { row: initialRow, token } = await getOrder(env, input);
        // Record a buyer request immediately even if Alipay is unavailable. The
        // next lookup and scheduled checks still verify reported orders.
        const review = path.endsWith("/report") && input.requestReview === true;
        const synced = review ? {row:initialRow, confirmed:false, error:undefined}
          : await syncVibePayOrder(env, initialRow, syncTelegram, path.endsWith("/report") || input.forceVerify === true, ctx);
        const row = synced.row;
        if (path.endsWith("/report")) {
          if (synced.confirmed) {
            return withCors(json(await publicOrder(env, row, token), 200, historyHeaders));
          }
          if (row.status === "pending" || row.status === "expired" || row.status === "cancelled") {
            const now = Date.now();
            const reportSql = "UPDATE orders SET status='reported',reportedAt=?,updatedAt=? WHERE id=? AND status IN ('pending','expired','cancelled') AND paidAt IS NULL";
            const reportGuard = (row.christmasGift ? " AND " + giftSlot : "") + (row.partnerGift ? " AND " + partnerGiftSlot : "");
            const reportArgs = [now, now, row.id, ...(row.christmasGift ? slotArgs(now, row.id, row.target) : []), ...(row.partnerGift ? partnerGiftSlotArgs(now, row.id, row.target) : [])];
            const changed = await env.DB.prepare(reportSql + reportGuard).bind(...reportArgs).run();
            if (!changed.meta.changes && (row.christmasGift || row.partnerGift)) {
              const latest = await env.DB.prepare("SELECT status, paidAt FROM orders WHERE id=?").bind(row.id).first<Row>();
              if (!latest?.paidAt && latest?.status !== "reported")
                throw new HttpError(409, "该笔特价订单已失效，请联系售后核查到账，切勿重复付款。");
            }
            if (changed.meta.changes) {
              syncTelegram();
              await queueOrderPush(env, row, "reported", ctx);
            }
          }
          const updated = await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(row.id).first<Row>();
          await queueOrderEmail(env, updated!, "reported", ctx);
          return withCors(json(await publicOrder(env, updated!, token), 200, historyHeaders));
        }
        return withCors(json(await publicOrder(env, row, token, Boolean(synced.error)), 200, historyHeaders));
      }
      throw new HttpError(404, "接口不存在");
    } catch (error) {
      if (error instanceof HttpError || error instanceof ApplicationError) return withCors(json({ message: error.message }, error.status));
      console.error("store_request_failed", error instanceof Error ? error.name : "UnknownError");
      return withCors(json({ message: "订单服务暂时不可用，请稍后重试" }, 500));
    }
  },
  async scheduled(_event: {scheduledTime: number}, env: Env,ctx?:ExecutionContextLike) {
    await expire(env,true);
    await Promise.all([
      sendSecurityPushes(env).catch(() => console.error("security_queue_failed")),
      (async () => {
        await reconcileRecentUnknownDeliveries(env).catch(() => console.error("delivery_reconcile_failed"));
        await syncPendingVibePayOrders(env,ctx).catch(() => console.error("vibe_pay_scheduled_sync_failed"));
        await retryVibePayInventoryDeliveries(env,ctx).catch(() => console.error("vibepay_inventory_retry_failed"));
        await Promise.all([
          syncTelegramOrders(env).catch(() => console.error("telegram_order_sync_failed")),
          sendOrderEmails(env),
          sendPartnerBonusMails(env),
          deliverBonusInvitations(env).catch(()=>console.error("partner_bonus_delivery_deferred")),
          sendWithdrawalNotices(env),
          sendOrderPushes(env),
          sendAgentPushes(env),
        ]);
      })(),
    ]);
  },
};
const securedWorker = {
  ...worker,
  async fetch(request: Request, env: Env, ctx: ExecutionContextLike): Promise<Response> {
    const render: {skin?: SkinSetting | null} = {};
    const response = await worker.fetch(request, env, ctx, render);
    return secureResponse(request, response, render.skin);
  },
};

export default securedWorker;
