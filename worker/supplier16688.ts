/** Server-side 16688 Open API client. Never expose credentials to the browser. */
import { gmailAccount, gptPlusPriceCents } from "../src/lib/products.ts";

export type SupplierCredentials = { appId: string; secret: string };
export const MUSE_BASIC_SUPPLIER = { goodsNo: "G66668406", priceCents: 1400 } as const;
export const MUSE_ACCOUNT_SUPPLIER = { goodsNo: "G37376813", priceCents: 1800 } as const;
export const GPT_SUPPLIER_PRODUCTS = {
  gmailAccount: { goodsNo: "G30430004", priceCents: gmailAccount.priceCents, title: gmailAccount.title },
  freeAccount: { goodsNo: "G42078548", priceCents: 500, title: "GPT · 白号（可换绑）" },
  mailCom: { goodsNo: "G24433963", priceCents: 500, title: "Mail.com · 邮箱账号" },
  halfPriceAccount: { goodsNo: "G26126458", priceCents: 1500, title: "GPT · 两个月半价资格账号" },
  halfPriceAccountOneMonth: { goodsNo: "G95786160", priceCents: 1500, title: "GPT · 一个月半价资格账号" },
  halfPriceTopup: { goodsNo: "G17614190", priceCents: 7500, title: "GPT · 一个月半价代充" },
  philippinesTopup: { goodsNo: "G53967132", priceCents: 12800, title: "GPT Plus 代充" },
  plusAccount: { goodsNo: "G39595340", priceCents: 4000, title: "GPT · Plus 成品账号" },
  vietnamPlus30: { goodsNo: "G82369242", priceCents: gptPlusPriceCents, title: "GPT Plus 成品号 · 1 个月全程质保" },
  plus15Day: { goodsNo: "G94215456", priceCents: 6900, title: "GPT · Plus 老号（15 天质保）" },
} as const;
// Only compatible account products are eligible; unknown or failing quotes never trigger fallback.
export const SUPPLIER_BACKUPS: Record<string, readonly string[]> = { museBasic: ["G43844575"], museWarranty: ["G27467630"], gmailAccount: ["G88230690"], halfPriceAccountOneMonth: ["G88655555", "G75777360", "G63757710"], philippinesTopup: ["G24324524", "G19335525"] };
type Parameter = string | number | boolean | null | Parameter[] | { [key: string]: Parameter };

function ordered(value: Parameter): Parameter {
  if (Array.isArray(value)) return value.map(ordered);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])]));
  return value;
}

export async function supplierRequest(credentials: SupplierCredentials, controller: string, action: string, data: Record<string, Parameter>, timeoutMs = 15000) {
  if (!credentials.appId || !credentials.secret) throw new Error("supplier_credentials_missing");
  const params: Record<string, Parameter> = { ...data, app_id: credentials.appId, timestamp: Math.floor(Date.now() / 1000), nonce: crypto.randomUUID().replaceAll("-", "") };
  const canonical = Object.keys(params).sort().map(key => {
    const value = params[key];
    return `${key}=${value !== null && typeof value === "object" ? JSON.stringify(ordered(value)) : String(value)}`;
  }).join("&");
  const message = `POST\n${controller.toLowerCase()}\n${action.toLowerCase()}\n${canonical}`;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(credentials.secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  const sign = Array.from(new Uint8Array(signature), b => b.toString(16).padStart(2, "0")).join("");
  const response = await fetch(`https://www.16688.com.cn/openApi/${controller}/${action}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...params, sign }), signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`supplier_http_${response.status}`);
  const result: unknown = await response.json();
  if (!result || typeof result !== "object" || !("code" in result)) throw new Error("supplier_invalid_response");
  return result;
}
