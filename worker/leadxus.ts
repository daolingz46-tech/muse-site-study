const baseUrl = "https://tal.leadxus.org/v1/reseller";

export const leadxusProducts = {
  museWarranty: {
    id: "8fb10c4e-7160-4dc1-858d-4edbd80aa257",
    instructions: "请在 https://muse.ai/ 使用邮件中的账号登录。如需登录验证码，请通过随账号提供的邮箱或取码链接查看。请在 8 小时内检查首次登录及 10 亿 Token 额度。",
  },
  vietnamPlus30: {
    id: "eb57a8fe-ee65-4246-9853-d03b329c5179",
    label: "💚 ChatGPT Plus 1 month full warranty",
    instructions: "请在 https://chatgpt.com/ 使用邮件中的独享账号登录。遇到双重验证时，将 2FA 密钥添加到你自己的验证器中生成验证码。如遇封号或订阅异常，请凭订单号联系店主。",
  },
  codexPhone: {
    id: "bbcbbd53-c7a6-49b5-ac39-1c5894ab4c86",
    label: "Codex Verify Phone",
    instructions: "请妥善保管交付凭据，仅用于本人获授权的操作。请勿向他人提供账号密码或短信验证码。如有问题请凭订单号联系店主。",
  },
  geminiPro3m: {
    id: "d800571c-94b6-4aa1-9a02-900f8e46b7f1",
    instructions: "兑换地址 https://bullshit.services/g3m\n请在兑换页面按提示为符合条件的 Google 个人账号开通 3 个月订阅，无需绑卡。请勿向他人提供密码、验证码或备用代码。兑换后请登录 Gemini 和 Antigravity 核对权益。如遇维护或排队，请保留卡密并稍后重试，遇到问题请及时联系店主。",
  },
  gmailAccount: {
    id: "57100db3-508b-4d2f-8a91-f05838204afa",
    instructions: "全新 Gmail 邮箱账号，支持手机 Gmail App 登录。请在收到邮件后尽快使用手机 Gmail App 添加账号并检查收件。登录质保仅限手机端 Gmail App。PC 或桌面端可尝试使用，兼容性不保证。如有手机端登录问题，请凭订单号联系售后。",
  },
} as const;

// Pre-switch Plus purchases did not persist the product ID with their quote.
export const previousPlusProductId = "9bf7042e-2181-4880-80d2-5d451aec76fa";

export function leadxusProduct(plan: string | null) {
  return plan && Object.hasOwn(leadxusProducts, plan) ? leadxusProducts[plan as keyof typeof leadxusProducts] : undefined;
}

export function leadxusConfigured(key: string | undefined): key is string {
  return Boolean(key?.startsWith("rsk_live_"));
}

type Money = { usd: string; micros: string };
type Product = {
  id: string;
  type: "instant" | "manual";
  available: boolean;
  stock_status?: string;
  min_quantity?: number;
  max_quantity?: number;
  variants: { id: string; available: boolean; price: Money }[];
  parameters?: { required: boolean }[];
};
type Order = {
  order_id: string;
  client_order_id: string;
  product: { id: string; variant_id: string };
  quantity: number;
  status: "pending" | "processing" | "completed" | "failed" | "cancelled" | "refunded";
  total_price: Money;
  delivery?: {
    instructions?: string;
    redeem_url?: string;
    items?: { credentials?: string; instructions?: string; redeem_url?: string }[];
  } | null;
};

export class LeadxusError extends Error {
  readonly code: string;

  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

async function request<T>(key: string, path: string, order?: object): Promise<T> {
  const headers = new Headers({ Authorization: `Bearer ${key}`, Accept: "application/json" });
  if (order) headers.set("Content-Type", "application/json");
  let response: Response;
  try {
    response = await fetch(baseUrl + path, {
      headers,
      method: order ? "POST" : "GET",
      ...(!order ? { cache: "no-store" as const } : {}),
      body: order ? JSON.stringify(order) : undefined,
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    });
  } catch { throw new LeadxusError("NETWORK_ERROR"); }
  if (response.status >= 300 && response.status < 400) throw new LeadxusError("UNEXPECTED_REDIRECT");
  if (response.headers.get("X-Sandbox") === "true") throw new LeadxusError("SANDBOX_RESPONSE");
  const result = await response.json().catch(() => null) as { success?: boolean; data?: T; error?: { code?: string } } | null;
  if (!response.ok || result?.success !== true || !result.data) {
    const code = result?.error?.code;
    throw new LeadxusError(typeof code === "string" && /^[A-Z_]{1,48}$/.test(code) ? code : "INVALID_RESPONSE");
  }
  return result.data;
}

function micros(value: unknown) {
  if (typeof value !== "string" || !/^[1-9]\d{0,10}$/.test(value)) throw new LeadxusError("INVALID_PRICE");
  return BigInt(value);
}

// RMB reference conversion. The supplier charges USD.
export function leadxusCostCents(value: string) {
  const denominator = BigInt(100_000_000);
  return Number((micros(value) * BigInt(67_057) + denominator / BigInt(2)) / denominator);
}

type CatalogEntry = Product & { name?: string; title?: string; description?: string };

// Keep catalog diagnostics restricted to inventory and ordering constraints.
function availabilityFields(item: object) {
  return Object.fromEntries(Object.entries(item).filter(([field, value]) =>
    /^(?:available|is_available|available_quantity|stock|in_stock|stock_count|stock_quantity|stock_status|inventory|quantity|remaining|status|enabled|active|min_quantity|max_quantity|unavailable_reason|availability)$/i.test(field)
    && (typeof value === "boolean" || typeof value === "number" || value === null ||
      (typeof value === "string" && /^[a-z0-9_ -]{1,40}$/i.test(value)))
  ));
}

function summarizeProduct(product: CatalogEntry) {
  const description = typeof product.description === "string" ? product.description : "";
  return {
    id: product.id, name: product.name || product.title, type: product.type,
    availability: availabilityFields(product),
    available: product.available, requiresInput: product.parameters?.some(p => p.required),
    mentionsAntigravity: /antigravity|反重力/i.test(description),
    mentionsGoogleAIPro: /google ai pro/i.test(description),
    variants: product.variants?.map(v => ({
      availability: availabilityFields(v),
      id: v.id, available: v.available, usd: v.price?.usd, micros: v.price?.micros,
    })),
  };
}

export async function leadxusCatalog(key: string, id: string, page: number) {
  if (id) return [summarizeProduct(await request<CatalogEntry>(key, "/products/" + encodeURIComponent(id)))];
  const result = await request<CatalogEntry[] | {items?: CatalogEntry[]; products?: CatalogEntry[]}>(key, "/products?page=" + page + "&limit=100");
  const items = Array.isArray(result) ? result : result.items ?? result.products;
  if (!Array.isArray(items)) throw new LeadxusError("INVALID_CATALOG");
  return items.map(summarizeProduct);
}

export async function leadxusQuote(key: string, productId: string, quantity = 1) {
  const quote = await leadxusListing(key, productId, quantity);
  if (!quote.available) throw new LeadxusError("PRODUCT_UNAVAILABLE");
  return quote;
}

export async function leadxusListing(key: string, productId: string, quantity = 1, requiredName?: string) {
  const product = await request<CatalogEntry>(key, `/products/${encodeURIComponent(productId)}`);
  if (requiredName && ((product.name || product.title || "").replace(/^👑\s*/u, "").trim() !== requiredName ||
      product.stock_status !== "in_stock" && product.stock_status !== "out_of_stock")) throw new LeadxusError("PRODUCT_CHANGED");
  if (product.id !== productId || product.type !== "instant" || product.variants?.length !== 1 ||
      product.parameters?.some(parameter => parameter.required)) throw new LeadxusError("PRODUCT_CHANGED");
  const variant = product.variants[0];
  const outOfStock = product.stock_status === "out_of_stock";
  const available = !outOfStock && product.available === true && variant.available === true;
  if (typeof variant.id !== "string" || !variant.id || variant.id.length > 64) throw new LeadxusError("PRODUCT_CHANGED");
  if (available && ((product.min_quantity ?? 1) > quantity || (product.max_quantity ?? 50) < quantity)) throw new LeadxusError("INVALID_QUANTITY");
  const unitMicros = micros(variant.price?.micros);
  const expectedMicros = unitMicros * BigInt(quantity);
  return {
    available, outOfStock, productAvailable: product.available, variantAvailable: variant.available,
    goodsNo: productId, supplierName: "Leadxus", variantId: variant.id,
    usd: (Number(expectedMicros) / 1_000_000).toFixed(6).replace(/(\.\d{2}\d*?)0+$/, "$1"), micros: expectedMicros.toString(),
    total: leadxusCostCents(expectedMicros.toString()) / 100, quantity,
  };
}

export function placeLeadxusOrder(key: string, productId: string, variantId: string, clientOrderId: string, quantity: number) {
  return request<Order>(key, "/orders", { product_id: productId, variant_id: variantId, quantity, client_order_id: clientOrderId });
}

export function readLeadxusOrder(key: string, orderId: string) {
  return request<Order>(key, `/orders/${encodeURIComponent(orderId)}`);
}
