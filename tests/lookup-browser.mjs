import { chromium, expect } from "@playwright/test";
const base = process.env.TEST_BASE_URL || "http://127.0.0.1:8787";
if (!/^http:\/\/(localhost|127\.0\.0\.1):/.test(base)) throw new Error("查询测试仅允许本地服务");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const owner = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await owner.newPage();
  await page.goto(base); await page.waitForLoadState("networkidle");
  if (new URL(page.url()).origin !== base) throw new Error("测试跳转到外部网站，已停止");
  const order = await page.evaluate(async () => {
    const r = await fetch("/api/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ product: "muse-token", planId: "10", inviteCode: "LOOKUP-CHECK-INVITE", method: "wechat", acceptedTerms: true, requestId: crypto.randomUUID() }) });
    if (!r.ok) throw Error("Create failed "+r.status+" "+(await r.json()).message); return r.json();
  });
  await page.goto(`${base}/#order=${order.id}&token=${order.token}`);
  await expect(page.getByRole("heading", { name: "支付订单" })).toBeVisible();
  await page.goto(base);
  await page.getByRole("button", { name: "邮箱查订单" }).click();
  await page.getByText("用订单码或订单编号查询").click();
  await expect(page.getByText("已保存的订单 · 无需复制")).toBeVisible();
  await expect(page.locator('#muse-order-token')).toHaveCount(0);
  await page.getByLabel("4 位订单码 / 订单编号").fill(order.code);
  await page.getByRole("button", { name: "查询订单", exact: true }).click();
  await expect(page.getByRole("heading", { name: "支付订单" })).toBeVisible();
  const stranger = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const remote = await stranger.newPage(); await remote.goto(base);
  await remote.getByRole("button", { name: "邮箱查订单" }).click();
  await remote.getByText("用订单码或订单编号查询").click();
  await remote.getByLabel("4 位订单码 / 订单编号").fill(order.code);
  await remote.getByRole("button", { name: "查询订单", exact: true }).click();
  await expect(remote.locator(".muse-error[role=alert]")).toContainText("验证下单邮箱");
  await expect(remote.locator("#history-email")).toBeFocused();
  await expect(remote.getByText("LOOKUP-CHECK-INVITE", {exact:true})).toHaveCount(0);
  await remote.getByLabel("4 位订单码 / 订单编号").fill(order.id);
  await remote.getByRole("button", { name: "查询订单", exact: true }).click();
  await expect(remote.locator(".muse-token-notice[role=status]")).toContainText(order.code);
  await expect(remote.getByText("LOOKUP-CHECK-INVITE", { exact: true })).toHaveCount(0);
  console.log("PASS: 本机短码恢复、跨设备短码验证提示、完整订单号仅返回摘要");
} finally { await browser.close(); }
