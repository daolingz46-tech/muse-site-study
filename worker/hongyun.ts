const endpoint = "https://hongyunai.pro/api/v3";
const demos = ["TEST-OK-0001", "TEST-FAIL-0001", "TEST-VERIFY-0001"];
const states = new Map([
  ["processing", "处理中，请稍后查单"],
  ["verifying", "核验中，请勿重充或退款"],
  ["succeeded", "已成功"],
  ["failed", "失败"],
]);
const cards = new Map([
  ["available", "可用"], ["used", "已用"], ["processing", "处理中"], ["invalid", "无效"],
]);

export class HongyunError extends Error {}

// Only return allowlisted fields. Upstream errors may echo account and card data.
export async function hongyun(key: string, input: Record<string, unknown>, send = fetch) {
  if (!/^hyv3_[a-zA-Z0-9_-]{16,150}$/.test(key)) throw new HongyunError("请先配置有效的鸿运 API Key");
  async function request(path: string, payload?: object) {
    const response = await send(endpoint + path, {
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      method: payload ? "POST" : "GET", body: payload && JSON.stringify(payload),
      signal: AbortSignal.timeout(8000), redirect: "error", cache: "no-store",
    });
    if (response.status === 401 || response.status === 403) throw new HongyunError("鉴权失败，请核对密钥和授权范围");
    const result = await response.json() as {ok?: boolean; data?: Record<string, unknown>};
    if (!response.ok || result?.ok !== true || !result.data) throw new HongyunError("平台未确认结果，请核对输入或稍后查单");
    return result.data;
  }
  if (input.action === "me") {
    await request("/me");
    return "鸿运 v3 鉴权通过";
  }
  if (input.action === "check") {
    const cdk = typeof input.value === "string" ? input.value.trim() : "";
    if (!/^[A-Za-z0-9_.:-]{4,256}$/.test(cdk)) throw new HongyunError("请填写单张鸿运卡密");
    const data = await request("/cards/check", {cdk});
    const rows = Array.isArray(data) ? data : data.cards ?? data.results ?? data.items;
    const row = Array.isArray(rows) ? rows[0] : data;
    const status = cards.get(row?.status);
    if (!status) throw new HongyunError("未识别验卡结果，请勿发货");
    return "卡密状态 · " + status;
  }
  const id = typeof input.id === "string" ? input.id : "";
  if (!/^[A-Za-z0-9_-]{4,64}$/.test(id)) throw new HongyunError("请填写有效的鸿运订单号");
  const sandbox = input.action === "sandbox";
  if (sandbox && (!/^demo-[a-f0-9-]{36}$/.test(id) || !demos.includes(String(input.value)) || typeof input.value !== "string"))
    throw new HongyunError("只允许指定的沙箱测试卡");
  if (!sandbox && input.action !== "lookup") throw new HongyunError("不支持该操作");
  // Never accept a live account session or a callback URL from the browser.
  const data = sandbox ? await request("/orders", {
    order_id: id, cdk: input.value, overwrite: false,
    session: {user: {email:"test@example.com"}, accessToken:"sandbox_tok"},
  }) : await request("/orders/" + id);
  if (data.order_id !== id || typeof data.status !== "string" || !states.has(data.status))
    throw new HongyunError("订单号或状态不匹配，请核查原单");
  const terminal = data.status === "failed" || data.status === "succeeded";
  if (data.final !== terminal) throw new HongyunError("状态尚未确认，请稍后查单");
  const release = data.status === "failed" ? (data.card_released === true ? "，卡已释放" : "，未确认释放，请勿重用") : "";
  return "订单状态 · " + states.get(data.status) + release;
}
