import { chromium, webkit, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";

// Serve the static export locally. All API calls, including the payment image, are synthetic.
const origin = new URL(process.env.TEST_BASE_URL || "http://127.0.0.1:18935").origin;
if (!/^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(origin)) throw new Error("仅允许在本机测试");
const useWebKit = process.env.STORE_WEBKIT === "1";
const browser = useWebKit ? await webkit.launch() : await chromium.launch(process.env.CI ? {} : { channel: "chrome" });

async function checkout(width, height, colorScheme) {
  const page = await browser.newPage({
    viewport: { width, height }, isMobile: true, hasTouch: true, colorScheme, reducedMotion: "reduce",
    serviceWorkers: "block", deviceScaleFactor: 1,
  });
  page.setDefaultTimeout(8000);
  const errors = [], attempts = [];
  let reported = 0;
  page.on("pageerror", error => errors.push(error.name));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: {
      async writeText(value) {
        if (!/^\d{4}$/.test(value)) throw new Error("Unexpected clipboard data");
      },
    }});
  });
  const order = {
    id: "M" + randomUUID().replaceAll("-", ""), token: randomUUID().replaceAll("-", "").repeat(2),
    code: "0123", product: "muse-token", title: "Muse Token · 100亿 Token",
    inviteCode: "MOCK-INVITE", amountCents: 2030, feeCents: 0, method: "wechat",
    createdAt: Date.now(), expiresAt: Date.now() + 900000, status: "pending", qrImageUrl: "/api/payment-qr/wechat",
  };
  await page.route("**/*", async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    if (!url.pathname.startsWith("/api/")) return request.method() === "GET" ? route.continue() : route.abort();
    if (url.pathname.startsWith("/api/payment-qr/")) return route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="260" height="260"><text x="55" y="130">模拟付款 · 无法支付</text></svg>',
    });
    switch (url.pathname) {
      case "/api/orders":
        attempts.push(request.postDataJSON());
        if (attempts.length === 1) return route.fulfill({ status: 503, json: { message: "模拟网络中断，请重试" } });
        return route.fulfill({ json: order });
      case "/api/orders/lookup":
        return route.fulfill({ json: order });
      case "/api/orders/report":
        if (request.postDataJSON().remarkConfirmed) reported++;
        order.status = "reported";
        return route.fulfill({ json: order });
      case "/api/catalog/custom":
        return route.fulfill({ json: { items: [] } });
      default:
        return route.fulfill({ json: { ok: true, stock: {}, counts: {} } });
    }
  });

  const submit = page.getByRole("button", { name: "确认订单" });
  const next = page.getByRole("button", { name: /继续下单/ });
  const email = page.locator("#muse-email");
  const method = page.getByRole("radio", { name: "微信支付" });
  const tab = async name => {
    const item = page.getByRole("tab", { name, exact: true });
    await item.scrollIntoViewIfNeeded();
    await item.tap();
    await expect(item).toHaveAttribute("aria-selected", "true");
  };
  const checkLayout = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(page.locator(".muse-checkout-viewport")).toHaveCSS("overflow-y", "visible");
  };
  const screenshot = async name => {
    if (process.env.STORE_EVIDENCE === "1") await page.screenshot({
      path: "temp/" + (useWebKit ? "webkit" : "chrome") + "-" + width + "-" + name + ".png",
      animations: "disabled",
    });
  };

  try {
    await page.goto(origin, { waitUntil: "networkidle" });
    await checkLayout();
    await expect(page.locator(".muse-mobile-mark")).toBeVisible();
    await expect(page.locator(".muse-product-stage")).toBeHidden();
    await expect(page.getByRole("checkbox")).toHaveCount(0);
    await expect(submit).toBeInViewport({ ratio: 1 });
    await page.getByRole("button", { name: "购买须知" }).tap();
    const terms = page.getByRole("dialog");
    await expect(terms).toContainText("7 天质保");
    await terms.locator(".muse-dialog-x").tap();
    await expect(terms).toHaveCount(0);
    await page.locator('input[name="muse-plan"][value="basic"]').check();
    await expect(page.locator(".muse-order-total")).toContainText("14.00");
    await submit.tap();
    await expect(email).toBeFocused();
    await expect(email).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#muse-email-hint")).toBeInViewport();
    await email.fill("mobile@example.com");
    await method.check();
    await submit.tap();
    await expect(page.locator(".muse-mobile-title")).toContainText("无 7 天质保");
    await expect(page.locator(".muse-mobile-review")).toContainText("微信支付¥14.00");
    await expect(next).toBeDisabled();
    await screenshot("notice");
    await page.getByRole("button", { name: "返回修改" }).tap();
    await expect(email).toHaveValue("mobile@example.com");
    await expect(method).toBeChecked();

    await tab("GPT");
    await checkLayout();
    await expect(email).toHaveValue("mobile@example.com");
    await expect(method).toBeChecked();
    await page.locator('input[value="halfPriceTopup"]').check();
    await submit.tap();
    await expect(page.locator("#muse-eligibility")).toBeFocused();
    await expect(page.locator("#muse-eligibility")).toBeInViewport();
    await page.locator("#muse-eligibility").check();
    await submit.tap();
    await expect(page.locator(".muse-mobile-review")).toContainText("75.00");
    await page.getByRole("button", { name: "返回修改" }).tap();
    await expect(page.locator("#muse-eligibility")).toBeChecked();

    await tab("Muse Token");
    await expect(page.locator("#muse-invite-code")).toBeVisible();
    await checkLayout();
    await expect(submit).toBeInViewport({ ratio: 1 });
    await submit.tap();
    const invite = page.locator("#muse-invite-code");
    await expect(invite).toBeFocused();
    await expect(invite).toHaveAttribute("aria-invalid", "true");
    await page.locator('input[name="token-plan"][value="100"]').check();
    await invite.fill(order.inviteCode);
    await invite.press("Enter");
    await expect(email).toBeFocused();
    await expect(email).toHaveValue("mobile@example.com");
    await expect(method).toBeChecked();
    await submit.tap();
    await checkLayout();
    await expect(page.locator(".muse-mobile-review")).toContainText("MOCK-INVITE");
    await expect(page.locator(".muse-mobile-review")).toContainText("微信支付¥20.30");
    await expect(next).toBeDisabled();
    expect(attempts).toHaveLength(0);
    await page.getByRole("checkbox", { name: /我已阅读并同意/ }).check();
    await expect(next).toBeEnabled({ timeout: 9000 });
    await next.tap();
    await expect(page.locator(".muse-notice").getByRole("alert")).toHaveText("模拟网络中断，请重试");
    await next.tap();
    await expect(page.getByRole("heading", { level: 1, name: "支付订单" })).toBeVisible();
    expect(attempts).toHaveLength(2);
    expect(attempts[1].requestId).toBeTruthy();
    expect(attempts[0].requestId === attempts[1].requestId).toBe(true);
    expect(attempts[1]).toMatchObject({
      product: "muse-token", planId: "100", inviteCode: order.inviteCode, email: "mobile@example.com",
      method: "wechat", acceptedTerms: true,
    });
    await checkLayout();
    await screenshot("order");
    const remark = page.getByRole("checkbox", { name: /我会在付款备注/ });
    const qr = page.getByRole("button", { name: /打开微信收款码/ });
    await expect(qr).toBeDisabled();
    await expect(remark).toBeDisabled();
    if (width < 350) {
      await page.evaluate(() => { navigator.clipboard.writeText = async () => { throw new Error("Clipboard unavailable"); }; });
    }
    await page.getByRole("button", { name: "复制订单码", exact: true }).tap();
    if (width < 350) {
      const code = page.getByLabel("4 位订单码", { exact: true });
      await expect(remark).toBeDisabled();
      expect(await code.evaluate(input => input.selectionEnd - input.selectionStart)).toBe(4);
      await code.dispatchEvent("copy");
    }
    await expect(qr).toBeDisabled();
    await remark.check();
    await qr.tap();
    await expect(page.getByRole("img", { name: "微信收款码" })).toBeVisible();
    const copy = page.getByRole("dialog").getByRole("button", { name: "复制", exact: true });
    expect((await copy.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await screenshot("qr");
    await page.getByRole("button", { name: "我已付款，通知店主核对" }).tap();
    await expect(page.getByRole("heading", { level: 1, name: "等待核实到账" })).toBeVisible();
    await checkLayout();
    await screenshot("reported");
    expect(reported).toBe(1);
    await page.getByRole("button", { name: "返回商品" }).tap();
    expect(await page.evaluate(() => !location.hash)).toBe(true);
    await page.getByRole("button", { name: "我的订单" }).tap();
    await page.locator("#muse-order-number").fill(order.code);
    await page.getByRole("button", { name: "查询订单" }).tap();
    await expect(page.getByRole("heading", { level: 1, name: "等待核实到账" })).toBeVisible();
    expect(errors).toEqual([]);
    console.log("PASS", browser.browserType().name(), width, colorScheme, "手机下单、校验、核对、重试、付款备注、查单");
  } finally {
    await page.close();
  }
}

try {
  await checkout(390, 744, "dark");
  await checkout(320, 568, "light");
} finally { await browser.close(); }
