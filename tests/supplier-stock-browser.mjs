import { chromium, expect } from "@playwright/test";

const base = "http://127.0.0.1:18935";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage();
  const requests = [];
  const products = [
    { key: "live", supplier: "A", fulfillment: "leadxus", title: "接口商品" },
    { key: "mailCom", supplier: "G111", fulfillment: "inventory", title: "库存商品",
      inventory: { available: 2, priced: 2, low: 200, high: 300 } },
    { key: "manual", fulfillment: "manual", title: "手工商品", lastCost: { cents: 425 } },
  ].map(item => ({ ...item, category: "测试", sales: 0 }));
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin !== base) return route.abort();
    if (!url.pathname.startsWith("/api/")) return route.continue();
    const key = url.pathname.split("/").at(-1);
    if (key === "catalog-suppliers") {
      requests.push(route.request().postDataJSON().key);
      if (requests.length === 2) return route.fulfill({ status: 502, json: {} });
      const available = requests.length > 2;
      return route.fulfill({ json: { items: [{ goodsNo: "A", name: "Leadxus", available,
        stock: available ? null : 0, usd: available ? "1.23" : "1.11", unitPrice: 8.25, quoteQuantity: 1 }] } });
    }
    const data = {
      "custom-products": { items: [] }, catalog: { products },
      orders: { orders: [], count: { total: 0 }, summary: { total: 0, awaiting: 0, processing: 0, completed: 0, revenueCents: 0, todayCents: 0 } },
      visits: { summary: { total: 0, today: 0, last7Days: 0 }, recent: [] },
      tutorial: { title: "教程", blocks: [] }, "email-status": { configured: true },
      inventory: { available: 0, basicAvailable: 0, gpt: [] },
    };
    return route.fulfill({ json: data[key] || {} });
  });
  await page.goto(base + "/admin/");
  await page.getByRole("button", { name: "商品与库存", exact: true }).click({ timeout: 6000 });
  const cards = page.locator(".owner-cost-card");
  await expect(cards.first()).toContainText("$1.11");
  await expect(cards.first()).toContainText("缺货");
  await expect(cards.nth(1)).toContainText("库存单价");
  await expect(cards.nth(2)).toContainText("¥4.25");
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 850 });
    expect(await cards.evaluateAll(nodes => nodes.every(n => n.getBoundingClientRect().right <= innerWidth && n.scrollWidth <= n.clientWidth))).toBe(true);
  }
  const refresh = page.getByRole("button", { name: "刷新采购价" });
  await refresh.click();
  await expect(cards.first()).toContainText("暂无报价");
  await refresh.click();
  await expect(cards.first()).toContainText("$1.23");
  await expect(cards.first()).toContainText("有货");
  await cards.first().getByRole("button").click();
  await expect(page.getByRole("dialog")).toContainText("$1.23");
  expect(requests).toEqual(["live", "live", "live"]);
  console.log("PASS: live costs, local stock, history, outages, refresh, source detail and responsive cards");
} finally {
  await browser.close();
}
