/** Server-side Alipay AI Pay (Vibe Pay / 即刻收直连买断模式) client. Never expose private keys to the browser. */

export const VIBE_PAY_API_PREFIX = "alipay.aipay.nowpaydirect.";
export const VIBE_PAY_DEFAULT_GATEWAY_URL = "https://openapi.alipay.com/gateway.do";
export const VIBE_PAY_DEFAULT_OUT_PRODUCT_ID = "DIRECT_87696cda28513a8cbf696ba5a6e983d3";
export const VIBE_PAY_DEFAULT_PRODUCT_KEY = "museWarranty";
export const VIBE_PAY_GPT_PLUS_OUT_PRODUCT_ID = "DIRECT_e99c088fcace39669224cc80cb23eec6";
export const VIBE_PAY_GEMINI_EARLY_OUT_PRODUCT_ID = "DIRECT_a6cca46550c83e8a8d0d6236db6a9139";
export const VIBE_PAY_GEMINI_REGULAR_OUT_PRODUCT_ID = "DIRECT_7be48bba096b35a6ba89cf333ea41925";
export const VIBE_PAY_DEFAULT_PRODUCTS: Readonly<Record<string, string>> = {
  museWarranty: VIBE_PAY_DEFAULT_OUT_PRODUCT_ID,
  museOld: "DIRECT_fdb0364827883efcb2bd880e5d204459",
  muse310: "DIRECT_51fb5feaf4bb3110a8e8152962b6346a",
  "token:300亿 Token": "DIRECT_e28bceccb44834c3beb4889b4b888428",
  "token:30亿 Token": "DIRECT_8823795a48cf353ba9e6334e13c5555",
  "token:10亿 Token": "DIRECT_0c5c60eaa63d31aa86c448802063ee98",
  gmailAccount: "DIRECT_4b7b955797cf37d9ad142185649d9f50",
  mailCom: "DIRECT_e7c940fa3ee03d7c8c1c154ad0253758",
  philippinesTopup: "DIRECT_093673cdbc59322b2db04bfea4fd2f5",
  codexPhone: "DIRECT_179761f9756a3c05b736c4f3ea24f2ba",
  vietnamPlus30: VIBE_PAY_GPT_PLUS_OUT_PRODUCT_ID,
  geminiPro3mEarly: VIBE_PAY_GEMINI_EARLY_OUT_PRODUCT_ID,
  geminiPro3mRegular: VIBE_PAY_GEMINI_REGULAR_OUT_PRODUCT_ID,
  "partner-basic": "DIRECT_9c684f954e963e718b41791096d973c9",
  "partner-basic-gift": "DIRECT_b650ca7b359a3ee9a6176cedd8cb4fca",
  "partner-pro": "DIRECT_a304dcd5739e30fe989ad582090fc3b9",
  "partner-max": "DIRECT_15406e1a16b830caab3e9f7d03fb1c76",
  "upgrade-basic-pro": "DIRECT_0e7d2f1742fe34d7b420748b0ee69cb0",
  "upgrade-basic-max": "DIRECT_e9b1e591a0c8322fb2b9ed7995ae3cf5",
  "upgrade-pro-max": "DIRECT_b2592e50e15539389c9b46114ab88dbd",
};

export type VibePayEnv = {
  VIBE_PAY_APP_ID?: string;
  VIBE_PAY_PRIVATE_KEY?: string;
  VIBE_PAY_ALIPAY_PUBLIC_KEY?: string;
  VIBE_PAY_GATEWAY_URL?: string;
  VIBE_PAY_OUT_PRODUCT_ID?: string;
  VIBE_PAY_PRODUCT_KEY?: string;
  VIBE_PAY_PRODUCTS?: string;
};

export type VibePayChargingOption = {
  skuId: string | null;
  displayName: string | null;
  price: string | null;
  priceCents: number | null;
};

export type VibePayChargeInfo = {
  outProductId: string;
  capabilityStatus: string;
  billingMode: string | null;
  productName: string | null;
  chargingOptions: VibePayChargingOption[];
  managementUrl: string | null;
};

export type VibePayConsultResult = {
  outProductId: string;
  externalBuyerId: string;
  decision: "ALLOW" | "PURCHASE_REQUIRED" | "DENY" | string;
  capabilityStatus: string | null;
  chargingOptions: VibePayChargingOption[];
  purchaseUrl: string | null;
  purchaseQrCode: string | null;
  reasonCode: string | null;
  reasonMessage: string | null;
  validFrom: string | null;
  validUntil: string | null;
};

export class VibePayError extends Error {
  readonly code: string;
  readonly subCode?: string;
  readonly subMessage?: string;

  constructor(code: string, message: string, subCode?: string, subMessage?: string) {
    super(message);
    this.name = "VibePayError";
    this.code = code;
    this.subCode = subCode;
    this.subMessage = subMessage;
  }
}

export function vibePayProductsMap(env: VibePayEnv): Record<string, string> {
  const map: Record<string, string> = { ...VIBE_PAY_DEFAULT_PRODUCTS };
  const raw = env.VIBE_PAY_PRODUCTS?.trim();
  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
          if (typeof value === "string" && key.trim() && value.trim()) {
            map[key.trim()] = value.trim();
          }
        }
      }
    } catch {
      /* Ignore malformed JSON override and keep defaults. */
    }
  }
  const singleKey = env.VIBE_PAY_PRODUCT_KEY?.trim();
  const singleId = env.VIBE_PAY_OUT_PRODUCT_ID?.trim();
  if (singleKey && singleId) {
    map[singleKey] = singleId;
  } else if (singleKey) {
    map[singleKey] = VIBE_PAY_DEFAULT_OUT_PRODUCT_ID;
  } else if (singleId) {
    map[VIBE_PAY_DEFAULT_PRODUCT_KEY] = singleId;
  }
  return map;
}

export function vibePayOutProductIdForKey(env: VibePayEnv, productKey: string, amountCents?: number): string | null {
  const map = vibePayProductsMap(env);
  if (productKey === "geminiPro3m" && amountCents !== undefined) {
    const priceKey = amountCents === 4900 ? "geminiPro3mEarly" : amountCents === 12000 ? "geminiPro3mRegular" : "";
    return priceKey && Object.hasOwn(map, priceKey) ? map[priceKey] : null;
  }
  return Object.hasOwn(map, productKey) ? map[productKey] : null;
}

export function vibePayOutProductId(env: VibePayEnv): string {
  const configured = env.VIBE_PAY_OUT_PRODUCT_ID?.trim();
  return configured || VIBE_PAY_DEFAULT_OUT_PRODUCT_ID;
}

export function vibePayProductKey(env: VibePayEnv): string {
  const configured = env.VIBE_PAY_PRODUCT_KEY?.trim();
  return configured || VIBE_PAY_DEFAULT_PRODUCT_KEY;
}

export function vibePayGatewayUrl(env: VibePayEnv): string {
  const configured = env.VIBE_PAY_GATEWAY_URL?.trim();
  if (!configured) return VIBE_PAY_DEFAULT_GATEWAY_URL;
  try {
    const parsed = new URL(configured);
    if (parsed.protocol === "https:") return parsed.toString();
  } catch {
    /* Fall back to official gateway if misconfigured. */
  }
  return VIBE_PAY_DEFAULT_GATEWAY_URL;
}

export function vibePayConfigured(env: VibePayEnv): boolean {
  return Boolean(
    env.VIBE_PAY_APP_ID?.trim() &&
    env.VIBE_PAY_PRIVATE_KEY?.trim() &&
    env.VIBE_PAY_ALIPAY_PUBLIC_KEY?.trim(),
  );
}

export function formatAlipayTimestamp(nowMs = Date.now()): string {
  const shanghai = new Date(nowMs + 8 * 3600_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${shanghai.getUTCFullYear()}-${pad(shanghai.getUTCMonth() + 1)}-${pad(shanghai.getUTCDate())} ${pad(shanghai.getUTCHours())}:${pad(shanghai.getUTCMinutes())}:${pad(shanghai.getUTCSeconds())}`;
}

export function parsePriceCents(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
    return Math.round(value * 100);
  }
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(trimmed);
  if (!match) return null;
  const yuan = Number(match[1]);
  const fen = Number((match[2] || "").padEnd(2, "0"));
  if (!Number.isSafeInteger(yuan) || !Number.isSafeInteger(fen)) return null;
  const cents = yuan * 100 + fen;
  return Number.isSafeInteger(cents) ? cents : null;
}

export function safePurchaseUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048 || /[\s\u0000-\u001f]/.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "alipays:") return trimmed;
  } catch {
    return null;
  }
  return null;
}

function safeQrContent(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048 || /[\u0000-\u001f]/.test(trimmed)) return null;
  return trimmed;
}

function stripPem(raw: string): Uint8Array {
  const cleaned = raw
    .replace(/\\n/g, "")
    .replace(/-----BEGIN [A-Z0-9 ]+-----/g, "")
    .replace(/-----END [A-Z0-9 ]+-----/g, "")
    .replace(/\s+/g, "");
  if (!cleaned) throw new VibePayError("INVALID_KEY", "支付宝密钥为空");
  try {
    const binary = atob(cleaned);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    throw new VibePayError("INVALID_KEY", "支付宝密钥 Base64 格式无效");
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(binary);
}

function base64ToBytes(encoded: string): Uint8Array {
  const cleaned = encoded.replace(/\s+/g, "");
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function buildAlipaySignString(params: Record<string, string>): string {
  return Object.keys(params)
    .filter(key => key !== "sign" && params[key] !== "")
    .sort()
    .map(key => `${key}=${params[key]}`)
    .join("&");
}

export async function signAlipayRsa2(content: string, privateKeyPem: string): Promise<string> {
  const keyBytes = stripPem(privateKeyPem);
  const key = await crypto.subtle.importKey(
    "pkcs8",
    keyBytes.buffer as ArrayBuffer,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(content),
  );
  return bytesToBase64(new Uint8Array(signature));
}

export async function verifyAlipayRsa2(content: string, signBase64: string, publicKeyPem: string): Promise<boolean> {
  if (!signBase64) return false;
  try {
    const keyBytes = stripPem(publicKeyPem);
    const sigBytes = base64ToBytes(signBase64);
    const key = await crypto.subtle.importKey(
      "spki",
      keyBytes.buffer as ArrayBuffer,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const verifyRaw = async (source: string) =>
      crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, sigBytes.buffer as ArrayBuffer, new TextEncoder().encode(source));
    if (await verifyRaw(content)) return true;
    // Alipay gateways may sign either escaped (\/) or unescaped (/) slashes.
    if (content.includes("\\/")) {
      return await verifyRaw(content.replaceAll("\\/", "/"));
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Extracts the exact raw JSON object substring for a top-level key such as
 * "alipay_aipay_nowpaydirect_purchase_consult_response" from the raw response text.
 */
export function extractAlipayResponseSource(rawText: string, responseKey: string): string | null {
  const length = rawText.length;
  let i = 0;

  const skipWhitespace = () => {
    while (i < length && (rawText[i] === " " || rawText[i] === "\t" || rawText[i] === "\r" || rawText[i] === "\n")) {
      i++;
    }
  };

  const readJsonString = (): string | null => {
    if (rawText[i] !== '"') return null;
    const start = i;
    i++;
    while (i < length) {
      const ch = rawText[i];
      if (ch === "\\") {
        i += 2;
        continue;
      }
      if (ch === '"') {
        i++;
        try {
          return JSON.parse(rawText.slice(start, i)) as string;
        } catch {
          return null;
        }
      }
      i++;
    }
    return null;
  };

  const skipJsonValue = (): { start: number; end: number } | null => {
    skipWhitespace();
    if (i >= length) return null;
    const start = i;
    const ch = rawText[i];
    if (ch === "{") {
      let depth = 0;
      let inString = false;
      while (i < length) {
        const cur = rawText[i];
        if (inString) {
          if (cur === "\\") { i += 2; continue; }
          if (cur === '"') inString = false;
        } else {
          if (cur === '"') inString = true;
          else if (cur === "{") depth++;
          else if (cur === "}") {
            depth--;
            if (depth === 0) {
              i++;
              return { start, end: i };
            }
          }
        }
        i++;
      }
      return null;
    }
    if (ch === "[") {
      let depth = 0;
      let inString = false;
      while (i < length) {
        const cur = rawText[i];
        if (inString) {
          if (cur === "\\") { i += 2; continue; }
          if (cur === '"') inString = false;
        } else {
          if (cur === '"') inString = true;
          else if (cur === "[") depth++;
          else if (cur === "]") {
            depth--;
            if (depth === 0) {
              i++;
              return { start, end: i };
            }
          }
        }
        i++;
      }
      return null;
    }
    if (ch === '"') {
      if (readJsonString() === null) return null;
      return { start, end: i };
    }
    while (i < length && rawText[i] !== "," && rawText[i] !== "}" && rawText[i] !== "]" && rawText[i] !== " " && rawText[i] !== "\t" && rawText[i] !== "\r" && rawText[i] !== "\n") {
      i++;
    }
    return { start, end: i };
  };

  skipWhitespace();
  if (rawText[i] !== "{") return null;
  i++;
  while (i < length) {
    skipWhitespace();
    if (rawText[i] === "}") return null;
    const key = readJsonString();
    if (key === null) return null;
    skipWhitespace();
    if (rawText[i] !== ":") return null;
    i++;
    const valueSpan = skipJsonValue();
    if (!valueSpan) return null;
    if (key === responseKey) {
      return rawText.slice(valueSpan.start, valueSpan.end);
    }
    skipWhitespace();
    if (rawText[i] === ",") {
      i++;
      continue;
    }
    if (rawText[i] === "}") return null;
    return null;
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

async function callVibePayApi(
  env: VibePayEnv,
  suffix: "charge.query" | "purchase.consult",
  bizContent: Record<string, unknown>,
  timeoutMs = 10000,
): Promise<Record<string, unknown>> {
  if (!vibePayConfigured(env)) {
    throw new VibePayError("NOT_CONFIGURED", "尚未配置支付宝 Vibe Pay 凭证");
  }
  const method = `${VIBE_PAY_API_PREFIX}${suffix}`;
  const params: Record<string, string> = {
    app_id: env.VIBE_PAY_APP_ID!.trim(),
    method,
    format: "JSON",
    charset: "utf-8",
    sign_type: "RSA2",
    timestamp: formatAlipayTimestamp(),
    version: "1.0",
    biz_content: JSON.stringify(bizContent),
  };
  const signString = buildAlipaySignString(params);
  params.sign = await signAlipayRsa2(signString, env.VIBE_PAY_PRIVATE_KEY!);

  const gateway = new URL(vibePayGatewayUrl(env));
  gateway.searchParams.set("charset", "utf-8");
  const requestBody = new URLSearchParams(params).toString();

  // Cross-border edge -> openapi.alipay.com occasionally stalls on a single TCP connection;
  // retry once on transient fetch/timeout failure (never on signed gateway responses).
  const fetchAttempt = async (ms: number): Promise<Response> => {
    const res = await fetch(gateway.toString(), {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=utf-8" },
      body: requestBody,
      signal: AbortSignal.timeout(ms),
    });
    if (!res.ok) {
      throw new VibePayError("GATEWAY_HTTP_ERROR", `支付宝网关 HTTP ${res.status}`);
    }
    return res;
  };
  let hedgeTimer: ReturnType<typeof setTimeout> | undefined;
  let hedgeStarted = false;
  let startHedge!: () => void;
  const hedgedAttempt = new Promise<Response>((resolve, reject) => {
    startHedge = () => {
      if (hedgeStarted) return;
      hedgeStarted = true;
      if (hedgeTimer !== undefined) clearTimeout(hedgeTimer);
      fetchAttempt(timeoutMs).then(resolve, reject);
    };
    hedgeTimer = setTimeout(startHedge, 2500);
  });
  const primaryAttempt = fetchAttempt(timeoutMs).then(
    res => {
      if (hedgeTimer !== undefined) clearTimeout(hedgeTimer);
      return res;
    },
    err => {
      startHedge();
      throw err;
    },
  );
  let response: Response;
  try {
    response = await Promise.any([primaryAttempt, hedgedAttempt]);
  } catch (aggError) {
    if (hedgeTimer !== undefined) clearTimeout(hedgeTimer);
    const errors = aggError instanceof AggregateError ? aggError.errors : [aggError];
    const vibeErr = errors.find((e): e is VibePayError => e instanceof VibePayError);
    if (vibeErr) throw vibeErr;
    response = await fetchAttempt(timeoutMs);
  }
  const rawText = await response.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new VibePayError("INVALID_JSON", "支付宝响应格式无效");
  }
  if (!isRecord(parsed)) {
    throw new VibePayError("INVALID_RESPONSE", "支付宝响应结构异常");
  }

  const responseKey = `${method.replaceAll(".", "_")}_response`;
  const responseSource = extractAlipayResponseSource(rawText, responseKey);
  const sign = readString(parsed.sign);
  if (!responseSource) {
    if (isRecord(parsed.error_response)) {
      const errCode = readString(parsed.error_response.code) ?? "GATEWAY_ERROR";
      const errSubCode = readString(parsed.error_response.sub_code) ?? undefined;
      const errSubMsg = readString(parsed.error_response.sub_msg) ?? readString(parsed.error_response.msg) ?? "支付宝网关返回错误";
      throw new VibePayError(errCode, errSubMsg, errSubCode, errSubMsg);
    }
    throw new VibePayError("MISSING_RESPONSE_NODE", "支付宝响应缺少业务节点");
  }
  if (!sign) {
    throw new VibePayError("MISSING_SIGNATURE", "支付宝响应缺少签名");
  }
  const verified = await verifyAlipayRsa2(responseSource, sign, env.VIBE_PAY_ALIPAY_PUBLIC_KEY!);
  if (!verified) {
    throw new VibePayError("INVALID_SIGNATURE", "支付宝响应验签失败");
  }

  const node: unknown = JSON.parse(responseSource);
  if (!isRecord(node)) {
    throw new VibePayError("MISSING_RESPONSE_NODE", "支付宝业务响应缺失");
  }
  const code = readString(node.code);
  const msg = readString(node.msg) ?? "未知错误";
  const subCode = readString(node.sub_code) ?? undefined;
  const subMsg = readString(node.sub_msg) ?? undefined;
  if (code !== "10000") {
    throw new VibePayError(code || "GATEWAY_ERROR", subMsg || msg, subCode, subMsg);
  }
  return node;
}

function parseChargingOptions(raw: unknown): VibePayChargingOption[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isRecord).map(item => {
    const price = readString(item.price);
    return {
      skuId: readString(item.sku_id),
      displayName: readString(item.display_name) ?? readString(item.name),
      price,
      priceCents: parsePriceCents(item.price),
    };
  });
}

export async function queryVibePayCharge(
  env: VibePayEnv,
  outProductId = vibePayOutProductId(env),
  timeoutMs = 12000,
): Promise<VibePayChargeInfo> {
  const productId = outProductId.trim();
  if (!productId || productId.length > 128) {
    throw new VibePayError("INVALID_OUT_PRODUCT_ID", "商品 ID 无效");
  }
  const node = await callVibePayApi(env, "charge.query", { out_product_id: productId }, timeoutMs);
  return {
    outProductId: productId,
    capabilityStatus: readString(node.capability_status) ?? "UNKNOWN",
    billingMode: readString(node.billing_mode),
    productName: readString(node.product_name),
    chargingOptions: parseChargingOptions(node.charging_options),
    managementUrl: safePurchaseUrl(node.management_url),
  };
}

export function isVibePayChargeReadyForAmount(charge: VibePayChargeInfo, expectedAmountCents: number): boolean {
  if (charge.capabilityStatus !== "ENABLED") return false;
  if (charge.billingMode && charge.billingMode !== "ONE_TIME") return false;
  const priced = charge.chargingOptions.filter(option => option.priceCents !== null);
  return priced.length > 0 && priced.every(option => option.priceCents === expectedAmountCents);
}

export function isVibePayConsultReadyForAmount(consult: VibePayConsultResult, expectedAmountCents: number): boolean {
  if (consult.decision !== "PURCHASE_REQUIRED") return false;
  if (!consult.purchaseUrl && !consult.purchaseQrCode) return false;
  if (consult.capabilityStatus && consult.capabilityStatus !== "ENABLED") return false;
  const priced = consult.chargingOptions.filter(option => option.priceCents !== null);
  if (priced.length === 0) return false;
  return priced.every(option => option.priceCents === expectedAmountCents);
}

export async function consultVibePayPurchase(
  env: VibePayEnv,
  input: {
    outProductId?: string;
    externalBuyerId: string;
    callbackUrl?: string;
  },
  timeoutMs = 12000,
): Promise<VibePayConsultResult> {
  const outProductId = (input.outProductId ?? vibePayOutProductId(env)).trim();
  const externalBuyerId = input.externalBuyerId.trim();
  if (!outProductId || outProductId.length > 128) {
    throw new VibePayError("INVALID_OUT_PRODUCT_ID", "商品 ID 无效");
  }
  if (!externalBuyerId || externalBuyerId.length > 128) {
    throw new VibePayError("INVALID_BUYER_ID", "买家标识无效");
  }
  const bizContent: Record<string, unknown> = {
    out_product_id: outProductId,
    external_buyer_id: externalBuyerId,
  };
  const safeCallback = input.callbackUrl ? safePurchaseUrl(input.callbackUrl) : null;
  // Alipay nowpaydirect enforces callback_url <= 128 characters.
  if (safeCallback && safeCallback.startsWith("https://") && safeCallback.length <= 128) {
    bizContent.callback_url = safeCallback;
  }
  const node = await callVibePayApi(env, "purchase.consult", bizContent, timeoutMs);
  return {
    outProductId,
    externalBuyerId,
    decision: readString(node.decision) ?? "DENY",
    capabilityStatus: readString(node.capability_status),
    chargingOptions: parseChargingOptions(node.charging_options),
    purchaseUrl: safePurchaseUrl(node.purchase_url),
    purchaseQrCode: safeQrContent(node.purchase_qr_code),
    reasonCode: readString(node.reason_code),
    reasonMessage: readString(node.reason_message),
    validFrom: readString(node.valid_from),
    validUntil: readString(node.valid_until),
  };
}
